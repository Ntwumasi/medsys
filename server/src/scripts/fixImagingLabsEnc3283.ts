/**
 * One-off (2026-12-05): encounter 3283 — Dr. Richardson entered 10 lab tests in
 * the Imaging tab, so they were saved as imaging orders, the lab never saw them,
 * and the invoice listed them as "Imaging: fbc [PRICE PENDING]".
 *
 * Moves each lab-like imaging order to a real lab order (catalog name + code,
 * original order time, new Path No), cancels the imaging order, and re-points its
 * invoice line at the lab order at the catalog price. The 12-lead ECG stays imaging.
 *
 *   npx ts-node src/scripts/fixImagingLabsEnc3283.ts          # dry run
 *   npx ts-node src/scripts/fixImagingLabsEnc3283.ts --apply  # write
 */
import pool from '../database/db';
import { resolveLabCatalogItems } from '../controllers/ordersController';

const ENCOUNTER_ID = 3283;
// 139 (H. pylori) and 140 (stool C/S) were already cancelled by reception — left alone.
const ORDER_IDS = [133, 134, 135, 136, 137, 138, 141, 142];
// "hbaic" is a typo the resolver can't read — pinned to the catalog's HbA1c.
const CODE_OVERRIDES: Record<number, string> = { 138: 'HbA1c' };
const APPLY = process.argv.includes('--apply');

async function main() {
  const orders = await pool.query(
    `SELECT io.*, p.gender FROM imaging_orders io JOIN patients p ON p.id = io.patient_id
      WHERE io.encounter_id = $1 AND io.id = ANY($2::int[]) ORDER BY io.id`,
    [ENCOUNTER_ID, ORDER_IDS]
  );
  if (orders.rows.length !== ORDER_IDS.length) throw new Error(`expected ${ORDER_IDS.length} orders, got ${orders.rows.length}`);

  const plan: any[] = [];
  for (const o of orders.rows) {
    if (o.status !== 'ordered') throw new Error(`imaging order ${o.id} is ${o.status}, not 'ordered'`);
    const { matches, unmatchedParts } = CODE_OVERRIDES[o.id]
      ? { matches: (await pool.query('SELECT * FROM lab_test_catalog WHERE test_code = $1 AND is_active = true', [CODE_OVERRIDES[o.id]])).rows, unmatchedParts: [] as string[] }
      : await resolveLabCatalogItems(null, o.imaging_type, { patientSex: o.gender });
    const m = matches.length === 1 && unmatchedParts.length === 0 ? matches[0] : null;
    const line = await pool.query(
      `SELECT id, invoice_id, description, unit_price FROM invoice_items
        WHERE reference_type = 'imaging_order' AND reference_id = $1`,
      [o.id]
    );
    plan.push({
      imaging_id: o.id,
      typed: o.imaging_type,
      catalog: m ? `${m.test_name} (${m.test_code})` : `NO SINGLE MATCH: ${JSON.stringify(matches.map((x: any) => x.test_name))} ${JSON.stringify(unmatchedParts)}`,
      catalog_price: m ? Number(m.base_price) : null,
      invoice_line: line.rows[0]?.id ?? null,
      line_price_now: line.rows[0]?.unit_price ?? null,
      _o: o, _m: m, _line: line.rows[0],
    });
  }
  console.table(plan.map(({ _o, _m, _line, ...r }) => r));

  if (!APPLY) { console.log('Dry run — nothing written. Re-run with --apply.'); return; }
  if (plan.some((p) => !p._m)) throw new Error('Some tests have no single catalog match — resolve by hand first.');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const d = new Date();
    const dateKey = String(d.getUTCDate()).padStart(2, '0') + String(d.getUTCMonth() + 1).padStart(2, '0');
    const invoiceIds = new Set<number>();
    for (const p of plan) {
      const o = p._o; const m = p._m;
      const seq = await client.query(
        `INSERT INTO path_no_counters (date_key, next_seq) VALUES ($1, 2)
         ON CONFLICT (date_key) DO UPDATE SET next_seq = path_no_counters.next_seq + 1, updated_at = CURRENT_TIMESTAMP
         RETURNING next_seq`, [dateKey]);
      const pathNo = `${dateKey}${String(seq.rows[0].next_seq - 1).padStart(3, '0')}`;
      const note = `Ordered as: ${o.imaging_type} (moved from imaging order #${o.id} — entered in the Imaging tab by mistake)`
        + (o.notes ? ` | ${o.notes}` : '');
      const lab = await client.query(
        `INSERT INTO lab_orders (patient_id, encounter_id, ordering_provider, entered_by, test_name, test_code, priority, notes, path_no, ordered_date)
         VALUES ($1,$2,$3,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
        [o.patient_id, o.encounter_id, o.ordering_provider, m.test_name, m.test_code, o.priority || 'routine', note, pathNo, o.ordered_date]
      );
      const labId = lab.rows[0].id;
      await client.query(
        `UPDATE imaging_orders SET status = 'cancelled',
           notes = COALESCE(notes || ' | ', '') || $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
        [o.id, `Moved to lab order #${labId} (lab test entered in Imaging tab)`]
      );
      if (p._line) {
        // Keep the price reception already set on the line (they are mid-checkout);
        // only the label and the link change. The lab-completion billing dedups on
        // (lab_order, id) + description, so it won't add a second line.
        const price = Number(p._line.unit_price) || 0;
        const desc = price > 0 ? `Lab: ${m.test_name}` : `Lab: ${m.test_name} [PRICE PENDING]`;
        await client.query(
          `UPDATE invoice_items SET description = $2, category = 'lab', charge_master_id = NULL,
             reference_type = 'lab_order', reference_id = $3
           WHERE id = $1`,
          [p._line.id, desc, labId]
        );
        invoiceIds.add(p._line.invoice_id);
      }
      await client.query(
        `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_values)
         VALUES (NULL, 'create', 'lab_order', $1, $2)`,
        [labId, JSON.stringify({ reason: 'moved from imaging order entered by mistake', imaging_order_id: o.id, encounter_id: o.encounter_id })]
      );
      console.log(`imaging #${o.id} "${o.imaging_type}" → lab order #${labId} ${m.test_name} (Path ${pathNo})`);
    }
    for (const id of invoiceIds) {
      await client.query(
        `UPDATE invoices SET
           subtotal = COALESCE((SELECT SUM(total_price) FROM invoice_items WHERE invoice_id = $1), 0),
           total_amount = COALESCE((SELECT SUM(total_price) FROM invoice_items WHERE invoice_id = $1), 0) + COALESCE(tax, 0),
           updated_at = CURRENT_TIMESTAMP
         WHERE id = $1`, [id]);
    }
    await client.query('COMMIT');
    console.log('Applied.');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => pool.end());
