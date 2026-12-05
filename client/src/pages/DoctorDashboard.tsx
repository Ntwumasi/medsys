import React, { useEffect, useState, useRef } from 'react';
import HomeVisitsPanel from '../components/HomeVisitsPanel';
import HomeVisitVitalsForm from '../components/HomeVisitVitalsForm';
import { useActiveId } from '../hooks/useActiveId';
import { useAuth } from '../context/AuthContext';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import apiClient from '../api/client';
import { imagingAPI } from '../api/imaging';
import HPAccordion from '../components/HPAccordion';
import LabResultsInline from '../components/LabResultsInline';
import { useNotification } from '../context/NotificationContext';
import { useDialog } from '../context/DialogContext';
import AppLayout from '../components/AppLayout';
import PatientStickyBar from '../components/PatientStickyBar';
import { useDesignSystemPage } from '../hooks/useDesignSystemPage';
import { SmartTextArea } from '../components/SmartTextArea';
import { parseMedicationName, calculateQuantity, FREQUENCY_OPTIONS } from '../utils/medicationParser';
import { AutocompleteInput } from '../components/AutocompleteInput';
import LabTestCatalogInput from '../components/LabTestCatalogInput';
import PatientQuickView from '../components/PatientQuickView';
import VitalSignsHistory from '../components/VitalSignsHistory';
import PastVisitsPanel from '../components/PastVisitsPanel';
import SuggestedTestsPanel from '../components/SuggestedTestsPanel';
import AllergyWarningModal from '../components/AllergyWarningModal';
import { playNotificationSound } from '../utils/notificationSound';
import AppSelect from '../components/ui/AppSelect';
import PrioritySelect from '../components/PrioritySelect';
import FrequencySelect from '../components/FrequencySelect';
import LabTestSetChips from '../components/LabTestSetChips';
import LabResultModal from '../components/LabResultModal';
import type { LabResultAlert } from '../components/LabResultModal';
import { useSmartPolling } from '../hooks/useSmartPolling';
import DashboardHeader, { StatPill } from '../components/DashboardHeader';
import InsightCard from '../components/ui/InsightCard';
import StatCard from '../components/ui/StatCard';
import type { SparkPoint } from '../components/ui/Sparkline';
import type { LabTestSetItem } from '../api/labTestSets';
import type { VitalSigns } from '../types';
import { calculateAge } from '../utils/age';

interface RoomEncounter {
  id: number;
  patient_id: number;
  patient_name: string;
  patient_number: string;
  encounter_number: string;
  date_of_birth?: string;
  gender?: string;
  room_number: string;
  room_name?: string;
  nurse_name?: string;
  chief_complaint: string;
  vital_signs?: VitalSigns;
  status?: string;
  vip_status?: 'silver' | 'gold' | 'platinum' | null;
  patient_allergies?: string;
  allergies_list?: Array<{ allergen: string; reaction: string; severity: string }>;
  soap_signed?: boolean;
  soap_signed_at?: string;
  soap_signed_by?: number;
  self_pay_tier?: number | null;
  is_home_visit?: boolean;
}

interface ClinicalNote {
  id: number;
  note_type: string;
  content: string;
  created_by_name: string;
  created_by_role: string;
  is_signed: boolean;
  signed_by_name?: string;
  created_at: string;
}

interface LabOrder {
  id: number;
  test_name: string;
  priority: string;
  status: string;
  results?: string;
  ordered_at: string;
  completed_at?: string;
}

interface ImagingOrder {
  id: number;
  imaging_type: string;
  body_part?: string;
  priority: string;
  status: string;
  // The backend aliases io.findings → results and io.completed_date →
  // completed_at / io.ordered_date → ordered_at so this shape matches
  // LabOrder. `findings` is kept for any consumer that reads the native
  // column name directly.
  results?: string;
  findings?: string;
  impression?: string;
  ordered_at: string;
  ordered_date?: string;
  completed_at?: string;
  completed_date?: string;
  study_instance_uid?: string | null;
  accession_number?: string | null;
}

interface PharmacyOrder {
  id: number;
  medication_name: string;
  dosage: string;
  frequency: string;
  route: string;
  quantity: number;
  refills: number;
  priority: string;
  status: string;
  ordered_date: string;
  dispensed_date?: string;
  dispensed_by_name?: string;
}

interface DoctorAlert {
  id: number;
  patient_id?: number;
  patient_name: string;
  patient_number: string;
  room_number?: string;
  test_name?: string;
  test_code?: string;
  path_no?: string;
  imaging_type?: string;
  body_part?: string;
  medication_name?: string;
  status: string;
  results?: string;
  result?: string;
  ordered_date?: string;
  result_date?: string;
  completed_date?: string;
  priority: string;
  result_document_id?: number | null;
  result_document_name?: string | null;
}

const DoctorDashboard: React.FC = () => {
  useDesignSystemPage();
  const patientHeaderRef = useRef<HTMLHeadingElement>(null);
  const { user } = useAuth();
  // Unacknowledged critical lab values on this doctor's orders.
  const [criticalAlerts, setCriticalAlerts] = useState<Array<{
    id: number; patient_name: string; patient_number: string; test_name: string;
    result_value: string; alert_type: string; created_at: string; room_number?: string | null;
  }>>([]);
  const [acknowledgingAlertId, setAcknowledgingAlertId] = useState<number | null>(null);
  // Unreviewed lab results older than the 30-day alerts window.
  const [olderUnreviewedLabs, setOlderUnreviewedLabs] = useState(0);
  const navigate = useNavigate();
  const location = useLocation();
  const { showToast } = useNotification();
  const { confirm: confirmDialog } = useDialog();
  const [roomEncounters, setRoomEncounters] = useState<RoomEncounter[]>([]);
  const prevEncounterCountRef = useRef<number>(0);
  const [selectedEncounter, _setSelectedEncounter] = useState<RoomEncounter | null>(null);
  const selectedEncounterRef = useRef<RoomEncounter | null>(null);
  const setSelectedEncounter = (enc: RoomEncounter | null | ((prev: RoomEncounter | null) => RoomEncounter | null)) => {
    if (typeof enc === 'function') {
      _setSelectedEncounter(prev => {
        const next = enc(prev);
        selectedEncounterRef.current = next;
        return next;
      });
    } else {
      selectedEncounterRef.current = enc;
      _setSelectedEncounter(enc);
    }
  };
  const [notes, setNotes] = useState<ClinicalNote[]>([]);
  const [loading, setLoading] = useState(true);

  // SOAP signing state
  const [soapSigned, setSoapSigned] = useState(false);
  const [soapSignedAt, setSoapSignedAt] = useState<string | null>(null);
  const [soapSignedBy, setSoapSignedBy] = useState<string | null>(null);

  // Forms state
  const [noteContent, setNoteContent] = useState('');
  const [nurseNoteContent, setNurseNoteContent] = useState('');
  const [proceduralNoteContent, setProceduralNoteContent] = useState('');

  // Multi-order state - arrays to hold pending orders
  const [pendingLabOrders, setPendingLabOrders] = useState<Array<{test_name: string, test_code?: string, priority: string, notes?: string, scheduled_time?: string, frequency?: string, occurrences?: number, customFrequency?: string}>>([]);
  // Guards against a double-click / double-submit creating duplicate orders.
  const [submittingOrders, setSubmittingOrders] = useState(false);
  const [pendingImagingOrders, setPendingImagingOrders] = useState<Array<{imaging_type: string, body_part: string, priority: string, notes?: string, confirm_not_lab?: boolean}>>([]);
  const [pendingPharmacyOrders, setPendingPharmacyOrders] = useState<Array<{medication_name: string, dosage: string, frequency: string, route: string, quantity: string, refills: string, days_supply: string, is_long_term: boolean, priority: string, notes?: string, inventory_id?: number, selling_price?: number, quantity_on_hand?: number, allow_duplicate?: boolean}>>([]);

  // Current order being added
  const [currentLabOrder, setCurrentLabOrder] = useState({test_name: '', test_code: '', priority: 'routine', notes: '', scheduled_time: '', frequency: 'once', occurrences: 1, customFrequency: ''});
  const [currentImagingOrder, setCurrentImagingOrder] = useState({imaging_type: '', body_part: '', priority: 'routine', notes: ''});
  const [currentPharmacyOrder, setCurrentPharmacyOrder] = useState<{medication_name: string, dosage: string, frequency: string, route: string, quantity: string, refills: string, days_supply: string, is_long_term: boolean, priority: string, notes: string, inventory_id?: number, selling_price?: number, quantity_on_hand?: number}>({medication_name: '', dosage: '', frequency: '', route: '', quantity: '', refills: '', days_supply: '', is_long_term: false, priority: 'routine', notes: ''});

  // Medication search state
  const [medSearchResults, setMedSearchResults] = useState<Array<{id: number, medication_name: string, generic_name: string, selling_price: number, quantity_on_hand: number, unit: string}>>([]);
  const [showMedSuggestions, setShowMedSuggestions] = useState(false);
  // True once a search has completed with zero matches — drives a friendly
  // "not in inventory, you can still prescribe" hint instead of a dead dropdown.
  const [medSearchNoMatch, setMedSearchNoMatch] = useState(false);
  const medSearchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestMedQuery = useRef<string>('');
  const medContainerRef = useRef<HTMLDivElement>(null);

  // Drug interaction state
  const [drugInteractions, setDrugInteractions] = useState<Array<{drug1: string, drug2: string, severity: string, description: string, recommendation: string}>>([]);
  const [showInteractionModal, setShowInteractionModal] = useState(false);
  const [checkingInteractions, setCheckingInteractions] = useState(false);
  const [allergyWarnings, setAllergyWarnings] = useState<Array<{allergen: string, reaction: string, severity: string, match_type: string, explanation: string}>>([]);
  const [showAllergyWarning, setShowAllergyWarning] = useState(false);

  // Clinical Notes Tab state
  const [clinicalNotesTab, setClinicalNotesTab] = useState<'soap' | 'doctor' | 'nurse' | 'instructions' | 'procedural'>('soap');
  // Clinical Notes "focus mode" — full-viewport overlay so doctors can chart
  // without the surrounding dashboard distracting. Toggled by a button in the
  // card header.
  const [clinicalNotesFullscreen, setClinicalNotesFullscreen] = useState(false);

  // Esc closes fullscreen
  useEffect(() => {
    if (!clinicalNotesFullscreen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setClinicalNotesFullscreen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [clinicalNotesFullscreen]);

  // Lab, Imaging and Pharmacy results state
  const [encounterLabOrders, setEncounterLabOrders] = useState<LabOrder[]>([]);
  const [encounterImagingOrders, setEncounterImagingOrders] = useState<ImagingOrder[]>([]);
  const [encounterPharmacyOrders, setEncounterPharmacyOrders] = useState<PharmacyOrder[]>([]);
  const [resultsTab, setResultsTab] = useState<'lab' | 'imaging' | 'pharmacy'>('lab');
  const [ordersTab, setOrdersTab] = useState<'actions' | 'lab' | 'imaging' | 'pharmacy'>('lab');
  // Start every patient on the Lab tab. The tab used to carry over, so after an
  // ECG on one patient the next patient's labs went in as imaging orders.
  const ordersTabEncounterId = selectedEncounter?.id ?? null;
  useEffect(() => { setOrdersTab('lab'); }, [ordersTabEncounterId]);

  // Doctor Alerts state
  const [labAlerts, setLabAlerts] = useState<DoctorAlert[]>([]);
  const [imagingAlerts, setImagingAlerts] = useState<DoctorAlert[]>([]);
  // Notification deep-link: id to resolve against the alert lists once loaded,
  // and the resolved alert to scroll to / flash.
  const [pendingHighlightId, setPendingHighlightId] = useState<number | null>(null);
  const [highlightAlertId, setHighlightAlertId] = useState<number | null>(null);
  const highlightRef = useRef<HTMLDivElement | null>(null);
  const [openedLabResult, setOpenedLabResult] = useState<LabResultAlert | null>(null);

  // 30-day personal trends for this doctor — patients seen, orders placed.
  const [doctorTrends, setDoctorTrends] = useState<{
    patients_seen: SparkPoint[];
    labs_ordered: SparkPoint[];
    imaging_ordered: SparkPoint[];
    rx_ordered: SparkPoint[];
  } | null>(null);

  useEffect(() => {
    apiClient
      .get('/doctor/trends?days=30')
      .then((res) => {
        const s = res.data.series;
        const map = (arr: Array<{ day: string; value: number }>): SparkPoint[] =>
          arr.map((p) => ({ label: p.day, value: p.value }));
        setDoctorTrends({
          patients_seen: map(s.patients_seen),
          labs_ordered: map(s.labs_ordered),
          imaging_ordered: map(s.imaging_ordered),
          rx_ordered: map(s.rx_ordered),
        });
      })
      .catch((err) => console.error('Failed to load doctor trends:', err));
  }, []);

  // Today's totals derived from the trend series — last element of each.
  const todaysPatients = doctorTrends?.patients_seen?.[doctorTrends.patients_seen.length - 1]?.value ?? 0;
  const todaysLabs = doctorTrends?.labs_ordered?.[doctorTrends.labs_ordered.length - 1]?.value ?? 0;
  const todaysImaging = doctorTrends?.imaging_ordered?.[doctorTrends.imaging_ordered.length - 1]?.value ?? 0;
  // Rx removed from Results Alerts at the doctor's request — dispenses are
  // billing/pharmacy events, not clinical results the doctor needs to chase.
  const [alertsTab, setAlertsTab] = useState<'lab' | 'imaging'>('lab');

  // Delinquent items state
  const [unsignedNotes, setUnsignedNotes] = useState<Array<{ id: number; encounter_number: string; patient_id: number; patient_name: string; patient_number: string; encounter_date: string; chief_complaint: string; status: string }>>([]);
  const [pendingLabs, setPendingLabs] = useState<Array<{ id: number; patient_name: string; patient_number: string; test_name: string; status: string; priority: string; ordered_date: string }>>([]);
  const [pendingImaging, setPendingImaging] = useState<Array<{ id: number; patient_name: string; patient_number: string; imaging_type: string; body_part?: string; status: string; priority: string; ordered_date: string }>>([]);
  const [pendingRx, setPendingRx] = useState<Array<{ id: number; patient_name: string; patient_number: string; medication_name: string; status: string; priority: string; ordered_date: string }>>([]);
  const [delinquentTab, setDelinquentTab] = useState<'unsigned' | 'labs' | 'imaging' | 'rx'>('unsigned');

  // Claims Review state
  const [pendingClaims, setPendingClaims] = useState<any[]>([]);
  const [selectedReviewClaim, setSelectedReviewClaim] = useState<any>(null);
  const [showClaimReviewModal, setShowClaimReviewModal] = useState(false);
  const [claimReviewNotes, setClaimReviewNotes] = useState('');

  // Patient Quick View state
  const [quickViewPatientId, setQuickViewPatientId] = useState<number | null>(null);

  // Vital Signs History state
  const [showVitalsHistory, setShowVitalsHistory] = useState(false);

  // Diagnosis state
  const [encounterDiagnoses, setEncounterDiagnoses] = useState<Array<{id: number; diagnosis_code: string; diagnosis_description: string; type: string; status: string}>>([]);
  const [currentDiagnosis, setCurrentDiagnosis] = useState({diagnosis_description: '', diagnosis_code: '', type: 'primary' as 'primary' | 'secondary'});
  // Set when the server rejects sign-off for a payer-billed patient with no
  // diagnosis; drives the banner on the Diagnoses card.
  const [diagnosisRequired, setDiagnosisRequired] = useState(false);

  // Follow-up modal state
  const [showFollowUpModal, setShowFollowUpModal] = useState(false);
  const [followUpRequired, setFollowUpRequired] = useState(false);
  const [followUpTimeframe, setFollowUpTimeframe] = useState('2 weeks');
  const [followUpReason, setFollowUpReason] = useState('');
  const [reviewRequired, setReviewRequired] = useState(false);
  const [reviewDate, setReviewDate] = useState('');
  const [reviewReason, setReviewReason] = useState('');
  const [patientNote, setPatientNote] = useState('');

  // Smart polling for the main dashboard queues — paused when tab hidden,
  // immediate refresh on tab-return.
  useSmartPolling(() => {
    loadRoomEncounters();
    loadDoctorAlerts();
    loadDelinquent();
    loadPendingClaims();
  }, 30_000, true);

  // Deep-link from a notification (e.g. "Lab Results Ready"): ?highlight=<id>.
  // Reacts to every query-string change, not just mount — clicking a
  // notification while already on /dashboard only mutates the search params and
  // does not remount, so a mount-only effect never fired.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const highlight = params.get('highlight');
    if (highlight) {
      const id = Number(highlight);
      if (!Number.isNaN(id)) setPendingHighlightId(id);
      navigate(location.pathname, { replace: true });
    }
  }, [location.search, navigate]);

  // Once the alerts are loaded, resolve the deep-link target: open the lab
  // result modal (or switch to the imaging tab) and flash the matching alert.
  useEffect(() => {
    if (pendingHighlightId == null) return;
    const lab = labAlerts.find((a) => a.id === pendingHighlightId);
    if (lab) {
      setAlertsTab('lab');
      setHighlightAlertId(lab.id);
      setOpenedLabResult({
        id: lab.id,
        test_name: lab.test_name,
        test_code: lab.test_code,
        path_no: lab.path_no,
        patient_name: lab.patient_name,
        patient_number: lab.patient_number,
        priority: lab.priority,
        status: lab.status,
        ordered_date: lab.ordered_date,
        result_date: lab.result_date || lab.completed_date,
        result: lab.result || lab.results,
        result_document_id: lab.result_document_id ?? null,
        result_document_name: lab.result_document_name ?? null,
        room_number: lab.room_number,
      });
      setPendingHighlightId(null);
      return;
    }
    const img = imagingAlerts.find((a) => a.id === pendingHighlightId);
    if (img) {
      setAlertsTab('imaging');
      setHighlightAlertId(img.id);
      setPendingHighlightId(null);
    }
    // If not found yet, leave it pending — this effect re-runs when the alert
    // lists update on the next poll.
  }, [pendingHighlightId, labAlerts, imagingAlerts]);

  // Scroll to + flash the highlighted alert, then clear after a few seconds.
  useEffect(() => {
    if (highlightAlertId == null) return;
    const el = highlightRef.current;
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    const t = setTimeout(() => setHighlightAlertId(null), 4000);
    return () => clearTimeout(t);
  }, [highlightAlertId]);

  // The encounter whose chart is on screen. Loaders drop any response for a
  // different encounter, so a slow reply for patient A can never land under
  // patient B; switching patients clears the chart before B's data arrives.
  const activeEncounterIdRef = useRef<number | null>(null);
  useEffect(() => {
    const id = selectedEncounter?.id ?? null;
    if (id !== activeEncounterIdRef.current) {
      activeEncounterIdRef.current = id;
      setNotes([]);
      setEncounterLabOrders([]);
      setEncounterImagingOrders([]);
      setEncounterPharmacyOrders([]);
      setEncounterDiagnoses([]);
      setSoapSigned(false);
      setSoapSignedAt(null);
      setSoapSignedBy(null);
    }
    if (selectedEncounter) {
      loadEncounterNotes(selectedEncounter.id);
      loadEncounterOrders(selectedEncounter.id);
      loadEncounterDiagnoses(selectedEncounter.id);
      loadSOAPSignStatus(selectedEncounter.id);
    }
  }, [selectedEncounter]);
  const isActiveEncounter = useActiveId<number | null>(selectedEncounter?.id ?? null);

  // Orders for the active encounter refresh on the same smart cadence so
  // labs/imaging/Rx the nurse just sent appear without a manual refresh.
  useSmartPolling(() => {
    if (selectedEncounter) loadEncounterOrders(selectedEncounter.id);
  }, 30_000, !!selectedEncounter);

  const loadRoomEncounters = async (): Promise<RoomEncounter[]> => {
    try {
      const res = await apiClient.get('/workflow/doctor/rooms');
      // Sort by newest first (highest ID = most recent)
      const encounters = (res.data.encounters || []).sort((a: RoomEncounter, b: RoomEncounter) => b.id - a.id);

      // Play notification sound when a new patient appears
      if (prevEncounterCountRef.current > 0 && encounters.length > prevEncounterCountRef.current) {
        playNotificationSound();
      }
      prevEncounterCountRef.current = encounters.length;

      setRoomEncounters(encounters);

      // Keep selectedEncounter in sync with latest data (e.g., nurse adds vitals)
      const currentSelected = selectedEncounterRef.current;
      if (currentSelected) {
        const updated = encounters.find((e: RoomEncounter) => e.id === currentSelected.id);
        if (updated) {
          setSelectedEncounter(updated);
        }
      } else if (encounters.length > 0) {
        // Auto-select the first patient with a room (or first patient if none have rooms)
        const withRoom = encounters.filter((e: RoomEncounter) => e.room_number && e.status !== 'cancelled');
        const firstPatient = withRoom.length > 0 ? withRoom[0] : encounters.filter((e: RoomEncounter) => e.status !== 'cancelled')[0];
        if (firstPatient) {
          setSelectedEncounter(firstPatient);
          loadSOAPSignStatus(firstPatient.id);
        }
      }
      return encounters;
    } catch (error: any) {
      console.error('Error loading room encounters:', error);
      const detail = error.response?.data?.detail || error.response?.data?.error || '';
      if (detail) showToast(`Patient list error: ${detail}`, 'error');
      return [];
    } finally {
      setLoading(false);
    }
  };

  const loadEncounterNotes = async (encounterId: number) => {
    try {
      const res = await apiClient.get(`/clinical-notes/encounter/${encounterId}`);
      if (!isActiveEncounter(encounterId)) return;
      const allNotes = res.data.notes || [];
      setNotes(allNotes);
    } catch (error) {
      console.error('Error loading notes:', error);
      if (isActiveEncounter(encounterId)) showToast("Couldn't load this patient's notes — reselect the patient to retry", 'error');
    }
  };

  const loadEncounterOrders = async (encounterId: number) => {
    try {
      const res = await apiClient.get(`/orders/encounter/${encounterId}`);
      if (!isActiveEncounter(encounterId)) return;
      setEncounterLabOrders(res.data.lab_orders || []);
      setEncounterImagingOrders(res.data.imaging_orders || []);
      setEncounterPharmacyOrders(res.data.pharmacy_orders || []);
    } catch (error) {
      // Background polling retries every 30s; keep what's shown for THIS
      // encounter rather than flashing an empty list.
      console.error('Error loading orders:', error);
    }
  };

  const loadDoctorAlerts = async () => {
    try {
      const res = await apiClient.get('/orders/doctor-alerts');
      setLabAlerts(res.data.lab_alerts || []);
      setImagingAlerts(res.data.imaging_alerts || []);
      setOlderUnreviewedLabs(res.data.older_unreviewed_lab_count || 0);
    } catch (error) {
      console.error('Error loading doctor alerts:', error);
    }
    try {
      const res = await apiClient.get('/lab/critical-alerts', { params: { unacknowledged_only: 'true', mine: 'true' } });
      setCriticalAlerts(res.data.alerts || []);
    } catch (error) {
      console.error('Error loading critical alerts:', error);
    }
  };

  const acknowledgeCriticalAlert = async (alertId: number) => {
    if (acknowledgingAlertId) return;
    setAcknowledgingAlertId(alertId);
    try {
      await apiClient.post(`/lab/critical-alerts/${alertId}/acknowledge`);
      setCriticalAlerts((prev) => prev.filter((a) => a.id !== alertId));
      showToast('Critical result acknowledged', 'success');
    } catch (error) {
      const msg = (error as { response?: { data?: { error?: string } } })?.response?.data?.error;
      showToast(msg || 'Could not acknowledge — try again', 'error');
    } finally {
      setAcknowledgingAlertId(null);
    }
  };

  const handleReviewLabResult = async (labOrderId: number) => {
    try {
      await apiClient.post(`/orders/lab/${labOrderId}/doctor-review`);
      showToast('Lab result reviewed and signed off', 'success');
      setOpenedLabResult(null);
      // Remove from alerts immediately
      setLabAlerts((prev) => prev.filter((a) => a.id !== labOrderId));
    } catch (error) {
      console.error('Error reviewing lab result:', error);
      showToast('Failed to review lab result', 'error');
    }
  };

  const loadDelinquent = async () => {
    try {
      const res = await apiClient.get('/orders/doctor-delinquent');
      setUnsignedNotes(res.data.unsigned_notes || []);
      setPendingLabs(res.data.pending_labs || []);
      setPendingImaging(res.data.pending_imaging || []);
      setPendingRx(res.data.pending_rx || []);
    } catch (error) {
      console.error('Error loading delinquent items:', error);
    }
  };

  const loadPendingClaims = async () => {
    try {
      const res = await apiClient.get('/claims/pending-review');
      setPendingClaims(res.data.claims || []);
    } catch (error) {
      console.error('Error loading pending claims:', error);
    }
  };

  const handleReviewClaim = async (claim: any) => {
    try {
      const res = await apiClient.get(`/claims/${claim.id}`);
      setSelectedReviewClaim(res.data.claim);
      setClaimReviewNotes('');
      setShowClaimReviewModal(true);
    } catch (error) {
      showToast('Failed to load claim details', 'error');
    }
  };

  const handleApproveClaim = async () => {
    if (!selectedReviewClaim) return;
    try {
      await apiClient.post(`/claims/${selectedReviewClaim.id}/doctor-approve`, {
        doctor_notes: claimReviewNotes
      });
      showToast('Claim approved successfully', 'success');
      setShowClaimReviewModal(false);
      loadPendingClaims();
    } catch (error) {
      showToast('Failed to approve claim', 'error');
    }
  };

  const handleRejectClaim = async () => {
    if (!selectedReviewClaim || !claimReviewNotes) {
      showToast('Please provide a reason for rejection', 'error');
      return;
    }
    try {
      await apiClient.post(`/claims/${selectedReviewClaim.id}/doctor-reject`, {
        doctor_notes: claimReviewNotes
      });
      showToast('Claim rejected', 'success');
      setShowClaimReviewModal(false);
      loadPendingClaims();
    } catch (error) {
      showToast('Failed to reject claim', 'error');
    }
  };

  // Handle signing SOAP note
  const handleSignSOAP = async () => {
    if (!selectedEncounter) return;

    const patientLabel = selectedEncounter.patient_name || 'this patient';
    const encounterLabel = selectedEncounter.encounter_number
      ? ` (Encounter ${selectedEncounter.encounter_number})`
      : '';

    if (!(await confirmDialog({
      title: 'Sign SOAP note?',
      message: `Sign the SOAP note for ${patientLabel}${encounterLabel}?\n\nOnce signed it cannot be edited.`,
      variant: 'success',
      confirmLabel: 'Sign',
    }))) {
      return;
    }

    try {
      await apiClient.post(`/hp/${selectedEncounter.id}/sign`);
      setSoapSigned(true);
      setSoapSignedAt(new Date().toLocaleString());
      setSoapSignedBy(user?.first_name && user?.last_name ? `Dr. ${user.first_name} ${user.last_name}` : 'Doctor');
      showToast(`SOAP note signed for ${patientLabel}`, 'success');
    } catch (error) {
      console.error('Error signing SOAP note:', error);
      showToast('Failed to sign SOAP note', 'error');
    }
  };

  // Reset SOAP sign state when encounter changes
  const loadSOAPSignStatus = async (encounterId: number) => {
    try {
      const response = await apiClient.get(`/hp/${encounterId}/status`);
      if (activeEncounterIdRef.current !== null && activeEncounterIdRef.current !== encounterId) return;
      setSoapSigned(response.data.is_signed || false);
      setSoapSignedAt(response.data.signed_at || null);
      setSoapSignedBy(response.data.signed_by_name || null);
    } catch (error) {
      console.error('Error loading SOAP status:', error);
      setSoapSigned(false);
      setSoapSignedAt(null);
      setSoapSignedBy(null);
    }
  };

  // Open an old unsigned encounter as if the patient were in a room — so
  // the doctor can edit any section of the chart (diagnoses, notes, SOAP),
  // then sign from the in-place Sign Note button at the bottom of the SOAP
  // accordion. Skips the /workflow/doctor/start call — that's for live
  // encounters; here we're catching up paperwork on a closed visit.
  const handleReviewUnsignedNote = (note: {
    id: number;
    patient_id: number;
    patient_name: string;
    patient_number: string;
    encounter_number: string;
    chief_complaint?: string;
    status?: string;
  }) => {
    const synthetic: RoomEncounter = {
      id: note.id,
      patient_id: note.patient_id,
      patient_name: note.patient_name,
      patient_number: note.patient_number,
      encounter_number: note.encounter_number,
      room_number: '', // closed visit — no room
      chief_complaint: note.chief_complaint || '',
      status: note.status,
    };
    setSelectedEncounter(synthetic);
    loadSOAPSignStatus(synthetic.id);
    // Scroll the chart panel into view so the doctor sees the change.
    setTimeout(() => {
      document
        .getElementById('selected-encounter-panel')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  // Handle selecting an encounter - also starts the doctor encounter if not already started
  const handleSelectEncounter = async (encounter: RoomEncounter) => {
    // Skip if already selected
    if (selectedEncounter?.id === encounter.id) return;

    // Orders added but not yet submitted belong to the CURRENT patient. They
    // used to survive a patient switch and could be submitted against the
    // next patient (or silently lost) — confirm, then clear them.
    const unsubmitted = pendingLabOrders.length + pendingImagingOrders.length + pendingPharmacyOrders.length;
    if (unsubmitted > 0) {
      const discard = await confirmDialog({
        title: 'Unsubmitted orders',
        message: `You have ${unsubmitted} order(s) for the current patient that have not been submitted. Switching patient will discard them.`,
        variant: 'warning',
        confirmLabel: 'Discard and switch',
      });
      if (!discard) return;
      setPendingLabOrders([]);
      setPendingImagingOrders([]);
      setPendingPharmacyOrders([]);
    }

    setSelectedEncounter(encounter);
    loadSOAPSignStatus(encounter.id);

    // Call doctor start endpoint to update workflow_status to 'with_doctor'
    // Only for encounters not already started by this doctor
    if (encounter.status !== 'with_doctor') {
      try {
        await apiClient.post('/workflow/doctor/start', {
          encounter_id: encounter.id,
        });
        loadRoomEncounters();
      } catch (error) {
        // Don't show error - this might fail if already started, which is fine
        console.error('Error starting doctor encounter:', error);
      }
    }
  };

  const handleAddDoctorNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEncounter || !noteContent) return;

    try {
      await apiClient.post('/clinical-notes', {
        encounter_id: selectedEncounter.id,
        patient_id: selectedEncounter.patient_id,
        note_type: 'doctor_general',
        content: noteContent,
      });

      showToast('Note added successfully', 'success');
      setNoteContent('');
      loadEncounterNotes(selectedEncounter.id);
    } catch (error) {
      console.error('Error adding note:', error);
      showToast('Failed to add note', 'error');
    }
  };

  const handleAddNurseNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEncounter || !nurseNoteContent) return;

    try {
      await apiClient.post('/clinical-notes', {
        encounter_id: selectedEncounter.id,
        patient_id: selectedEncounter.patient_id,
        note_type: 'doctor_to_nurse',
        content: nurseNoteContent,
      });

      showToast('Nurse note added successfully', 'success');
      setNurseNoteContent('');
      loadEncounterNotes(selectedEncounter.id);
    } catch (error) {
      console.error('Error adding nurse note:', error);
      showToast('Failed to add nurse note', 'error');
    }
  };

  const handleAddProceduralNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEncounter || !proceduralNoteContent) return;

    try {
      await apiClient.post('/clinical-notes', {
        encounter_id: selectedEncounter.id,
        patient_id: selectedEncounter.patient_id,
        note_type: 'doctor_procedural',
        content: proceduralNoteContent,
      });

      showToast('Procedural note added successfully', 'success');
      setProceduralNoteContent('');
      loadEncounterNotes(selectedEncounter.id);
    } catch (error) {
      console.error('Error adding procedural note:', error);
      showToast('Failed to add procedural note', 'error');
    }
  };

  const handleSignNote = async (noteId: number) => {
    if (!(await confirmDialog({
      title: 'Sign note?',
      message: 'Are you sure you want to sign this note? It will be locked and cannot be modified.',
      variant: 'success',
      confirmLabel: 'Sign',
    }))) {
      return;
    }

    try {
      await apiClient.post(`/clinical-notes/${noteId}/sign`);
      showToast('Note signed and chart updated', 'success');
      if (selectedEncounter) {
        loadEncounterNotes(selectedEncounter.id);
      }
    } catch (error) {
      console.error('Error signing note:', error);
      showToast('Failed to sign note', 'error');
    }
  };

  // Add orders to pending arrays
  const handleAddLabOrder = async () => {
    if (!currentLabOrder.test_name) {
      showToast('Please enter a test name', 'warning');
      return;
    }
    const nameLC = currentLabOrder.test_name.trim().toLowerCase();
    const hasFrequency = currentLabOrder.frequency !== 'once';
    // Recurring orders (frequency != once) allow duplicates
    const inPending = !hasFrequency && pendingLabOrders.some(o => o.test_name.trim().toLowerCase() === nameLC);
    const inSubmitted = !hasFrequency && encounterLabOrders.some(o => o.test_name?.toLowerCase() === nameLC && o.status !== 'cancelled');
    if (inPending || inSubmitted) {
      const proceed = await confirmDialog({
        title: 'Duplicate order',
        message: `"${currentLabOrder.test_name}" has already been ${inPending ? 'added to the pending list' : 'ordered for this encounter'}. Do you want to add it again?`,
        variant: 'warning',
        confirmLabel: 'Yes, add anyway',
        cancelLabel: 'No, skip',
      });
      if (!proceed) return;
    }
    // Build the order with frequency info in notes
    const orderToAdd = { ...currentLabOrder };
    const freqText = currentLabOrder.frequency === 'custom' ? (currentLabOrder.customFrequency || 'Custom') :
                     currentLabOrder.frequency === 'daily' ? 'Daily' :
                     currentLabOrder.frequency === 'weekly' ? 'Weekly' :
                     currentLabOrder.frequency !== 'once' ? `Q${currentLabOrder.frequency.toUpperCase()}` : '';

    if (hasFrequency && currentLabOrder.frequency !== 'custom' && currentLabOrder.occurrences > 1) {
      // For preset frequencies with occurrences, batch-create multiple entries
      orderToAdd.priority = 'scheduled'; // backend needs this for calendar
      const orders = Array.from({ length: currentLabOrder.occurrences }, (_, i) => ({
        ...orderToAdd,
        notes: `${orderToAdd.notes ? orderToAdd.notes + ' | ' : ''}${freqText} #${i + 1} of ${currentLabOrder.occurrences}`,
      }));
      setPendingLabOrders([...pendingLabOrders, ...orders]);
    } else if (hasFrequency) {
      // Custom or single recurring
      orderToAdd.priority = 'scheduled';
      orderToAdd.notes = `${orderToAdd.notes ? orderToAdd.notes + ' | ' : ''}Frequency: ${freqText}`;
      setPendingLabOrders([...pendingLabOrders, orderToAdd]);
    } else {
      setPendingLabOrders([...pendingLabOrders, orderToAdd]);
    }
    setCurrentLabOrder({test_name: '', test_code: '', priority: 'routine', notes: '', scheduled_time: '', frequency: 'once', occurrences: 1, customFrequency: ''});
  };

  // Apply a saved test set: append any tests that aren't already staged
  // (case-insensitive name match). The set's default_priority wins for new
  // tests; existing ones keep their current priority.
  const handleApplyLabTestSet = (items: LabTestSetItem[]) => {
    setPendingLabOrders(prev => {
      const existing = new Set(prev.map(o => o.test_name.trim().toLowerCase()));
      const additions = items
        .filter(it => !existing.has(it.test_name.trim().toLowerCase()))
        .map(it => ({ test_name: it.test_name, priority: it.default_priority || 'routine' }));
      return [...prev, ...additions];
    });
  };

  const handleAddImagingOrder = async () => {
    if (!currentImagingOrder.imaging_type) {
      showToast('Please enter imaging type', 'warning');
      return;
    }
    const typeLC = currentImagingOrder.imaging_type.trim().toLowerCase();
    const partLC = (currentImagingOrder.body_part || '').trim().toLowerCase();
    const label = `${currentImagingOrder.imaging_type}${currentImagingOrder.body_part ? ' (' + currentImagingOrder.body_part + ')' : ''}`;
    const isScheduled = currentImagingOrder.priority === 'scheduled';
    const inPending = !isScheduled && pendingImagingOrders.some(o => o.imaging_type.trim().toLowerCase() === typeLC && (o.body_part || '').trim().toLowerCase() === partLC);
    const inSubmitted = !isScheduled && encounterImagingOrders.some(o => (o as any).imaging_type?.toLowerCase() === typeLC && ((o as any).body_part || '').toLowerCase() === partLC && o.status !== 'cancelled');
    if (inPending || inSubmitted) {
      const proceed = await confirmDialog({
        title: 'Duplicate order',
        message: `"${label}" has already been ${inPending ? 'added to the pending list' : 'ordered for this encounter'}. Do you want to add it again?`,
        variant: 'warning',
        confirmLabel: 'Yes, add anyway',
        cancelLabel: 'No, skip',
      });
      if (!proceed) return;
    }
    // A lab test typed here would go to the imaging department, never the lab
    // (2026-12-05: ten labs entered on the Imaging tab). Offer to move it.
    let confirmNotLab = false;
    try {
      const { data } = await apiClient.get('/orders/imaging/lab-check', { params: { name: currentImagingOrder.imaging_type.trim() } });
      const labTest = data?.lab_test as { test_name: string; test_code: string } | null;
      if (labTest) {
        const moveToLab = await confirmDialog({
          title: 'This is a lab test',
          message: `"${currentImagingOrder.imaging_type.trim()}" is a lab test (${labTest.test_name}), not imaging. Imaging orders never reach the lab. Move it to Lab orders?`,
          variant: 'warning',
          confirmLabel: 'Move to Lab orders',
          cancelLabel: 'No, it really is imaging',
        });
        if (moveToLab) {
          setPendingLabOrders(prev => [...prev, {
            test_name: labTest.test_name,
            test_code: labTest.test_code,
            priority: currentImagingOrder.priority,
            notes: currentImagingOrder.notes || undefined,
          }]);
          setCurrentImagingOrder({imaging_type: '', body_part: '', priority: 'routine', notes: ''});
          setOrdersTab('lab');
          showToast(`${labTest.test_name} added to Lab orders`, 'success');
          return;
        }
        confirmNotLab = true;
      }
    } catch {
      // The check is advisory — the server refuses a lab test on submit anyway.
    }
    setPendingImagingOrders([...pendingImagingOrders, { ...currentImagingOrder, ...(confirmNotLab ? { confirm_not_lab: true } : {}) }]);
    setCurrentImagingOrder({imaging_type: '', body_part: '', priority: 'routine', notes: ''});
  };

  // Search pharmacy inventory for medication autocomplete
  const searchMedications = (query: string) => {
    setCurrentPharmacyOrder(prev => ({ ...prev, medication_name: query, inventory_id: undefined, selling_price: undefined, quantity_on_hand: undefined }));

    if (medSearchTimeout.current) clearTimeout(medSearchTimeout.current);

    if (query.length < 2) {
      setMedSearchResults([]);
      setShowMedSuggestions(false);
      setMedSearchNoMatch(false);
      return;
    }

    const thisQuery = query;
    latestMedQuery.current = thisQuery;
    medSearchTimeout.current = setTimeout(async () => {
      try {
        const res = await apiClient.get(`/inventory/search?q=${encodeURIComponent(query)}`);
        // Ignore stale responses: on a slow link an earlier request can resolve
        // after a later one and wipe the dropdown. Only apply if still current.
        if (latestMedQuery.current !== thisQuery) return;
        const meds = res.data.medications || [];
        setMedSearchResults(meds);
        setShowMedSuggestions(meds.length > 0);
        setMedSearchNoMatch(meds.length === 0);
      } catch (error) {
        console.error('Error searching medications:', error);
      }
    }, 200);
  };

  const selectMedication = (med: { id: number, medication_name: string, generic_name: string, selling_price: number, quantity_on_hand: number }) => {
    const parsed = parseMedicationName(med.medication_name);
    setCurrentPharmacyOrder(prev => ({
      ...prev,
      medication_name: med.medication_name,
      inventory_id: med.id,
      selling_price: med.selling_price,
      quantity_on_hand: med.quantity_on_hand,
      dosage: parsed.dosage || prev.dosage,
      route: parsed.route || prev.route,
    }));
    setShowMedSuggestions(false);
    setMedSearchResults([]);
    setMedSearchNoMatch(false);
  };

  // Close medication suggestions on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (medContainerRef.current && !medContainerRef.current.contains(e.target as Node)) {
        setShowMedSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Auto-calculate quantity when frequency and days_supply change
  useEffect(() => {
    const freq = currentPharmacyOrder.frequency;
    const days = parseInt(currentPharmacyOrder.days_supply);
    if (freq && days > 0) {
      const calc = calculateQuantity(freq, days);
      if (calc !== null) {
        setCurrentPharmacyOrder(prev => {
          if (prev.quantity !== String(calc)) {
            return { ...prev, quantity: String(calc) };
          }
          return prev;
        });
      }
    }
  }, [currentPharmacyOrder.frequency, currentPharmacyOrder.days_supply]);

  const handleAddPharmacyOrder = async () => {
    if (!currentPharmacyOrder.medication_name) {
      showToast('Please enter medication name', 'warning');
      return;
    }

    if (selectedEncounter) {
      setCheckingInteractions(true);

      // 1. Check allergy cross-reactivity first. If the check itself FAILS,
      // don't silently skip it — force an explicit decision to prescribe without
      // the safety screen (a check-service outage must not quietly bypass it).
      let allergyCheckFailed = false;
      try {
        const allergyRes = await apiClient.post('/allergy-check', {
          patient_id: selectedEncounter.patient_id,
          medication_name: currentPharmacyOrder.medication_name,
        });

        if (allergyRes.data.warnings && allergyRes.data.warnings.length > 0) {
          setAllergyWarnings(allergyRes.data.warnings);
          setShowAllergyWarning(true);
          setCheckingInteractions(false);
          return; // Wait for user override
        }
      } catch (error) {
        console.error('Error checking allergies:', error);
        allergyCheckFailed = true;
      }
      if (allergyCheckFailed) {
        setCheckingInteractions(false);
        const proceed = await confirmDialog({
          title: 'Allergy check unavailable',
          message: `Could not verify allergies for "${currentPharmacyOrder.medication_name}" — the safety check failed to run. Prescribe WITHOUT an allergy check?`,
          variant: 'danger',
          confirmLabel: 'Prescribe anyway',
          cancelLabel: 'Cancel',
        });
        if (!proceed) return;
        setCheckingInteractions(true);
      }

      // 2. Check for drug interactions — same fail-safe.
      let interactionCheckFailed = false;
      try {
        const response = await apiClient.post('/drug-interactions/check', {
          patientId: selectedEncounter.patient_id,
          medication: currentPharmacyOrder.medication_name,
        });

        if (response.data.interactions && response.data.interactions.length > 0) {
          setDrugInteractions(response.data.interactions);
          setShowInteractionModal(true);
          setCheckingInteractions(false);
          return; // Don't add yet, wait for user confirmation
        }
      } catch (error) {
        console.error('Error checking drug interactions:', error);
        interactionCheckFailed = true;
      }
      if (interactionCheckFailed) {
        setCheckingInteractions(false);
        const proceed = await confirmDialog({
          title: 'Interaction check unavailable',
          message: `Could not verify drug interactions for "${currentPharmacyOrder.medication_name}" — the safety check failed to run. Prescribe WITHOUT an interaction check?`,
          variant: 'danger',
          confirmLabel: 'Prescribe anyway',
          cancelLabel: 'Cancel',
        });
        if (!proceed) return;
      }
      setCheckingInteractions(false);
    }

    // No warnings found, add the medication
    addMedicationToList();
  };

  const addMedicationToList = async (overrideReason?: string) => {
    const nameLC = currentPharmacyOrder.medication_name.trim().toLowerCase();
    const inPending = pendingPharmacyOrders.some(o => o.medication_name.trim().toLowerCase() === nameLC);
    const inSubmitted = encounterPharmacyOrders.some(o => (o as any).medication_name?.toLowerCase() === nameLC && o.status !== 'cancelled');
    const isDuplicate = inPending || inSubmitted;
    if (isDuplicate) {
      const proceed = await confirmDialog({
        title: 'Duplicate order',
        message: `"${currentPharmacyOrder.medication_name}" has already been ${inPending ? 'added to the pending list' : 'ordered for this encounter'}. Do you want to add it again?`,
        variant: 'warning',
        confirmLabel: 'Yes, add anyway',
        cancelLabel: 'No, skip',
      });
      if (!proceed) return;
    }
    // Persist the clinical justification when a safety warning was overridden —
    // previously the reason was only toasted and never saved with the order.
    const baseOrder = overrideReason
      ? { ...currentPharmacyOrder, notes: [currentPharmacyOrder.notes, `Safety override: ${overrideReason}`].filter(Boolean).join(' | ') }
      : { ...currentPharmacyOrder };
    // When the prescriber confirmed re-ordering a med already on the encounter,
    // flag it so the backend accepts the intentional repeat (e.g. a 2nd
    // salbutamol dose) instead of hard-blocking it with a 409.
    const orderToAdd = isDuplicate ? { ...baseOrder, allow_duplicate: true } : baseOrder;
    setPendingPharmacyOrders([...pendingPharmacyOrders, orderToAdd]);
    setCurrentPharmacyOrder({medication_name: '', dosage: '', frequency: '', route: '', quantity: '', refills: '', days_supply: '', is_long_term: false, priority: 'routine', notes: ''});
    setDrugInteractions([]);
    setShowInteractionModal(false);
  };

  const handleConfirmMedicationWithInteraction = () => {
    showToast('Medication added with documented interaction warning', 'warning');
    addMedicationToList();
  };

  // Remove orders from pending arrays
  const handleRemoveLabOrder = (index: number) => {
    setPendingLabOrders(pendingLabOrders.filter((_, i) => i !== index));
  };

  const handleEditLabOrder = (index: number) => {
    const order = pendingLabOrders[index];
    setCurrentLabOrder({ ...order, test_code: order.test_code ?? '', notes: order.notes ?? '', scheduled_time: order.scheduled_time ?? '', frequency: order.frequency ?? 'once', occurrences: order.occurrences ?? 1, customFrequency: order.customFrequency ?? '' });
    setPendingLabOrders(pendingLabOrders.filter((_, i) => i !== index));
  };

  const handleRemoveImagingOrder = (index: number) => {
    setPendingImagingOrders(pendingImagingOrders.filter((_, i) => i !== index));
  };

  const handleEditImagingOrder = (index: number) => {
    const order = pendingImagingOrders[index];
    setCurrentImagingOrder({ ...order, notes: order.notes ?? '' });
    setPendingImagingOrders(pendingImagingOrders.filter((_, i) => i !== index));
  };

  const handleRemovePharmacyOrder = (index: number) => {
    setPendingPharmacyOrders(pendingPharmacyOrders.filter((_, i) => i !== index));
  };

  const handleEditPharmacyOrder = (index: number) => {
    const order = pendingPharmacyOrders[index];
    setCurrentPharmacyOrder({ ...order, notes: order.notes ?? '' });
    setPendingPharmacyOrders(pendingPharmacyOrders.filter((_, i) => i !== index));
  };

  // Submit all pending orders
  const handleSubmitAllOrders = async () => {
    if (!selectedEncounter) return;
    if (submittingOrders) return; // already in flight — ignore extra clicks

    const totalOrders = pendingLabOrders.length + pendingImagingOrders.length + pendingPharmacyOrders.length;

    if (totalOrders === 0) {
      showToast('Please add at least one order before submitting', 'warning');
      return;
    }

    if (!(await confirmDialog({ title: 'Submit orders?', message: `Submit ${totalOrders} order(s)?`, confirmLabel: 'Submit' }))) {
      return;
    }

    setSubmittingOrders(true);
    const baseData = {
      patient_id: selectedEncounter.patient_id,
      encounter_id: selectedEncounter.id,
    };
    // Each order leaves the pending list the moment it is created, so a
    // failure part-way through never leaves already-created orders behind to
    // be submitted again (that used to duplicate orders and charges).
    const labsLeft = [...pendingLabOrders];
    const imagingLeft = [...pendingImagingOrders];
    const pharmacyLeft = [...pendingPharmacyOrders];
    let submitted = 0;
    let skipped = 0;
    let failedName = '';
    try {
      // Lab orders (strip frontend-only fields)
      while (labsLeft.length) {
        const order = labsLeft[0];
        failedName = order.test_name || 'lab order';
        const { frequency: _f, occurrences: _o, customFrequency: _c, scheduled_time: _st, ...labFields } = order as any;
        void _f; void _o; void _c; void _st;
        await apiClient.post('/orders/lab', { ...baseData, ...labFields });
        labsLeft.shift();
        submitted++;
      }

      while (imagingLeft.length) {
        const order = imagingLeft[0];
        failedName = order.imaging_type || 'imaging order';
        await apiClient.post('/orders/imaging', { ...baseData, ...order });
        imagingLeft.shift();
        submitted++;
      }

      // Pharmacy orders. If the backend reports the med is already on this
      // encounter (409), confirm the intentional repeat and retry with the
      // override — covers legit re-dosing (e.g. a 2nd salbutamol dose) even when
      // the on-screen order list was stale and didn't pre-flag it.
      while (pharmacyLeft.length) {
        const order = pharmacyLeft[0];
        failedName = order.medication_name || 'prescription';
        try {
          await apiClient.post('/orders/pharmacy', { ...baseData, ...order });
          submitted++;
        } catch (err: any) {
          if (
            err?.response?.status === 409 &&
            err?.response?.data?.code === 'DUPLICATE_MEDICATION' &&
            !order.allow_duplicate
          ) {
            const proceed = await confirmDialog({
              title: 'Already ordered',
              message: `"${order.medication_name}" is already on this encounter. Prescribe another dose anyway?`,
              variant: 'warning',
              confirmLabel: 'Yes, add another dose',
              cancelLabel: 'Skip this one',
            });
            if (proceed) {
              await apiClient.post('/orders/pharmacy', { ...baseData, ...order, allow_duplicate: true });
              submitted++;
            } else {
              skipped++;
            }
          } else {
            throw err;
          }
        }
        pharmacyLeft.shift();
      }

      showToast(
        `Submitted ${submitted} order(s)${skipped ? ` (${skipped} skipped as already ordered)` : ''}.`,
        'success'
      );
    } catch (error: any) {
      console.error('Error submitting orders:', error);
      const msg = error?.response?.data?.error || error?.message || 'Unknown error';
      const remaining = labsLeft.length + imagingLeft.length + pharmacyLeft.length;
      showToast(
        `${submitted} of ${totalOrders} order(s) submitted. "${failedName}" failed: ${msg}. ` +
          `The ${remaining} not yet submitted are still in your list — fix and submit again.`,
        'error'
      );
    } finally {
      setPendingLabOrders(labsLeft);
      setPendingImagingOrders(imagingLeft);
      setPendingPharmacyOrders(pharmacyLeft);
      // Refresh the orders display so the doctor sees what was created
      if (selectedEncounter) loadEncounterOrders(selectedEncounter.id);
      setSubmittingOrders(false);
    }
  };

  const handleCompleteEncounter = () => {
    if (!selectedEncounter) {
      showToast('Please select a patient first', 'warning');
      return;
    }
    // Completing with staged-but-unsubmitted orders meant the pharmacy/lab
    // never received them (patient leaves without their meds).
    const unsubmitted = pendingLabOrders.length + pendingImagingOrders.length + pendingPharmacyOrders.length;
    if (unsubmitted > 0) {
      showToast(`Submit or remove the ${unsubmitted} pending order(s) before completing the visit`, 'warning');
      return;
    }
    // Reset follow-up form and open modal
    setFollowUpRequired(false);
    setFollowUpTimeframe('2 weeks');
    setFollowUpReason('');
    setReviewRequired(false);
    setReviewDate('');
    setReviewReason('');
    setPatientNote('');
    setShowFollowUpModal(true);
  };

  const handleConfirmCompleteEncounter = async () => {
    if (!selectedEncounter) return;

    const homeVisit = !!selectedEncounter.is_home_visit;
    try {
      showToast(homeVisit ? 'Finishing home visit…' : 'Alerting nurse...', 'info');
      const response = await apiClient.post('/workflow/doctor/complete-encounter', {
        encounter_id: selectedEncounter.id,
        follow_up_required: followUpRequired,
        follow_up_timeframe: followUpRequired ? followUpTimeframe : null,
        follow_up_reason: followUpRequired ? followUpReason : null,
        review_required: reviewRequired,
        review_date: reviewRequired ? reviewDate : null,
        review_reason: reviewRequired ? reviewReason : null,
        // Only sent when written, so signing off again doesn't wipe an earlier note.
        ...(patientNote.trim() ? { patient_note: patientNote.trim() } : {}),
      });
      console.log('Alert nurse response:', response.data);

      const parts: string[] = [homeVisit ? `Home visit for ${selectedEncounter.patient_name} finished.` : 'Nurse alerted.'];
      if (followUpRequired) parts.push(homeVisit ? `Follow-up home visit booked (${followUpTimeframe}).` : `Follow-up visit marked (${followUpTimeframe}).`);
      if (reviewRequired) parts.push(`Review call scheduled for ${reviewDate}.`);
      if (!homeVisit && !followUpRequired && !reviewRequired) parts.push('Patient is ready for follow-up care.');
      const message = parts.join(' ');
      showToast(message, 'success');

      setShowFollowUpModal(false);
      setSelectedEncounter(null);
      loadRoomEncounters();
    } catch (error: any) {
      console.error('Error alerting nurse:', error);
      const detail = error.response?.data?.detail ? ` (${error.response.data.detail})` : '';
      const errorMessage = error.response?.data?.error || error.message || 'Failed to alert nurse';

      // The server blocks sign-off for insurer/corporate-billed patients with no
      // diagnosis. A toast alone would leave the doctor staring at a modal that
      // won't close, so send them straight to the field that's missing.
      if (error.response?.data?.code === 'DIAGNOSIS_REQUIRED') {
        setShowFollowUpModal(false);
        setDiagnosisRequired(true);
        setTimeout(() => {
          document.getElementById('diagnoses-section')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 100);
      }

      showToast(`${errorMessage}${detail}`, 'error');
    }
  };

  // Diagnosis management
  const loadEncounterDiagnoses = async (encounterId: number) => {
    try {
      const response = await apiClient.get(`/encounters/${encounterId}`);
      if (!isActiveEncounter(encounterId)) return;
      setEncounterDiagnoses(response.data.encounter?.diagnoses || response.data.diagnoses || []);
      // Fresh chart — drop any warning left over from the previous patient.
      setDiagnosisRequired(false);
    } catch (error) {
      console.error('Error loading diagnoses:', error);
      if (isActiveEncounter(encounterId)) showToast("Couldn't load this patient's diagnoses — reselect the patient to retry", 'error');
    }
  };

  const handleAddDiagnosis = async () => {
    if (!selectedEncounter || !currentDiagnosis.diagnosis_description) {
      showToast('Please enter a diagnosis description', 'warning');
      return;
    }
    try {
      await apiClient.post('/encounters/diagnoses', {
        encounter_id: selectedEncounter.id,
        patient_id: selectedEncounter.patient_id,
        diagnosis_description: currentDiagnosis.diagnosis_description,
        diagnosis_code: currentDiagnosis.diagnosis_code || null,
        type: currentDiagnosis.type,
      });
      showToast('Diagnosis added', 'success');
      setCurrentDiagnosis({diagnosis_description: '', diagnosis_code: '', type: 'primary'});
      setDiagnosisRequired(false);
      loadEncounterDiagnoses(selectedEncounter.id);
    } catch (error) {
      showToast('Failed to add diagnosis', 'error');
    }
  };

  // Cancel encounter (no-show / abandonment)
  const handleCancelEncounter = async () => {
    if (!selectedEncounter) return;
    if (!(await confirmDialog({ title: 'Cancel encounter?', message: `Cancel encounter for ${selectedEncounter.patient_name}? This will mark the visit as cancelled and release the room.`, variant: 'danger', confirmLabel: 'Cancel encounter', cancelLabel: 'Keep' }))) return;

    try {
      await apiClient.put(`/encounters/${selectedEncounter.id}`, { status: 'cancelled' });
      // Release the room
      try {
        await apiClient.post('/workflow/release-room', { encounter_id: selectedEncounter.id, release_only: true });
      } catch (_) { /* room may not be assigned */ }
      showToast(`Encounter cancelled for ${selectedEncounter.patient_name}`, 'success');
      setSelectedEncounter(null);
      loadRoomEncounters();
    } catch (error) {
      showToast('Failed to cancel encounter', 'error');
    }
  };

  // Cancel a lab order
  const handleCancelLabOrder = async (orderId: number) => {
    if (!(await confirmDialog({ title: 'Cancel lab order?', message: 'Cancel this lab order?', variant: 'warning', confirmLabel: 'Cancel order', cancelLabel: 'Keep' }))) return;
    try {
      await apiClient.put(`/orders/lab/${orderId}`, { status: 'cancelled' });
      showToast('Lab order cancelled', 'success');
      if (selectedEncounter) loadEncounterOrders(selectedEncounter.id);
    } catch (error) {
      showToast('Failed to cancel lab order', 'error');
    }
  };

  // Cancel an imaging order
  const handleCancelImagingOrder = async (orderId: number) => {
    if (!(await confirmDialog({ title: 'Cancel imaging order?', message: 'Cancel this imaging order?', variant: 'warning', confirmLabel: 'Cancel order', cancelLabel: 'Keep' }))) return;
    try {
      await apiClient.put(`/orders/imaging/${orderId}`, { status: 'cancelled' });
      showToast('Imaging order cancelled', 'success');
      if (selectedEncounter) loadEncounterOrders(selectedEncounter.id);
    } catch (error) {
      showToast('Failed to cancel imaging order', 'error');
    }
  };

  // Cancel a pharmacy/medication order
  const handleCancelPharmacyOrder = async (orderId: number) => {
    if (!(await confirmDialog({ title: 'Cancel medication order?', message: 'Cancel this medication order?', variant: 'warning', confirmLabel: 'Cancel order', cancelLabel: 'Keep' }))) return;
    try {
      await apiClient.put(`/orders/pharmacy/${orderId}`, { status: 'cancelled' });
      showToast('Medication order cancelled', 'success');
      if (selectedEncounter) loadEncounterOrders(selectedEncounter.id);
    } catch (error) {
      showToast('Failed to cancel medication order', 'error');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-ds-accent"></div>
      </div>
    );
  }

  return (
    <AppLayout designSystem>
      <DashboardHeader
        title="Doctor Dashboard"
        stats={(
          <>
            <StatPill label="active" value={roomEncounters.length} tone={roomEncounters.length > 0 ? 'primary' : 'neutral'} title="Active patients in rooms" />
            <StatPill label="results" value={labAlerts.length + imagingAlerts.length} tone={(labAlerts.length + imagingAlerts.length) > 0 ? 'warning' : 'neutral'} title="New lab + imaging results" />
            <StatPill label="to sign" value={unsignedNotes.length + pendingLabs.length + pendingImaging.length + pendingRx.length} tone={(unsignedNotes.length + pendingLabs.length + pendingImaging.length + pendingRx.length) > 0 ? 'danger' : 'neutral'} title="Unsigned SOAP notes + verbal orders to co-sign" />
          </>
        )}
      />

      {criticalAlerts.length > 0 && (
        <section role="alert" className="mb-4 rounded-ds-card border-2 border-ds-critical-border bg-ds-critical-soft p-4">
          <h2 className="!text-base font-bold text-ds-critical-text mb-2">
            {criticalAlerts.length} critical lab result{criticalAlerts.length > 1 ? 's' : ''} — act now
          </h2>
          <ul className="space-y-2">
            {criticalAlerts.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 bg-ds-surface rounded-lg border border-ds-critical-border px-3 py-2">
                <div className="min-w-0">
                  <p className="font-semibold text-ds-text">
                    {a.patient_name} <span className="font-normal text-ds-text-muted">· {a.patient_number}{a.room_number ? ` · Room ${a.room_number}` : ''}</span>
                  </p>
                  <p className="text-sm text-ds-critical-text">
                    <span className="font-bold">{a.result_value}</span> ({a.test_name}, {a.alert_type === 'critical_low' ? 'critically low' : 'critically high'})
                    <span className="text-ds-text-muted"> · {new Date(a.created_at).toLocaleString()}</span>
                  </p>
                </div>
                <button
                  onClick={() => acknowledgeCriticalAlert(a.id)}
                  disabled={acknowledgingAlertId === a.id}
                  className="min-h-ds-touch px-3 py-1.5 text-sm font-semibold text-white bg-ds-critical rounded-lg hover:bg-ds-critical/90 disabled:opacity-50"
                >
                  {acknowledgingAlertId === a.id ? 'Saving…' : 'Acknowledge'}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 30-day personal stat strip — today's count up top, sparkline
          shows the doctor's own arc over the last month. */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <StatCard
          title="Patients seen today"
          value={todaysPatients}
          variant={todaysPatients > 0 ? 'primary' : 'neutral'}
          series={doctorTrends?.patients_seen}
          trendDirection="up-is-good"
        />
        <StatCard
          title="Labs ordered"
          value={todaysLabs}
          variant={todaysLabs > 0 ? 'secondary' : 'neutral'}
          series={doctorTrends?.labs_ordered}
          trendDirection="up-is-good"
        />
        <StatCard
          title="Imaging ordered"
          value={todaysImaging}
          variant={todaysImaging > 0 ? 'info' : 'neutral'}
          series={doctorTrends?.imaging_ordered}
          trendDirection="up-is-good"
        />
        <StatCard
          title="Prescriptions"
          value={doctorTrends?.rx_ordered?.[doctorTrends.rx_ordered.length - 1]?.value ?? 0}
          variant={(doctorTrends?.rx_ordered?.[doctorTrends.rx_ordered.length - 1]?.value ?? 0) > 0 ? 'success' : 'neutral'}
          series={doctorTrends?.rx_ordered}
          trendDirection="up-is-good"
        />
      </div>

      {/* Auto-derived insight — surface the most pressing thing the
          doctor should do before patient care starts. */}
      {(() => {
        if (unsignedNotes.length >= 3) {
          return (
            <div className="mb-4">
              <InsightCard
                tone="warning"
                title={`${unsignedNotes.length} encounter notes still unsigned`}
                body="Unsigned notes block billing and audit. Take a few minutes to review and sign them."
              />
            </div>
          );
        }
        const newResults = labAlerts.length + imagingAlerts.length;
        if (newResults >= 3) {
          return (
            <div className="mb-4">
              <InsightCard
                tone="info"
                title={`${newResults} new result${newResults === 1 ? '' : 's'} ready to review`}
                body="Open Results Alerts to view inline — no need to navigate to each patient's chart."
              />
            </div>
          );
        }
        if (roomEncounters.length === 0 && unsignedNotes.length === 0 && newResults === 0) {
          return (
            <div className="mb-4">
              <InsightCard
                tone="positive"
                title="Inbox at zero"
                body="No active patients, unsigned notes, or pending results. Great moment for a coffee or to catch up on the day."
              />
            </div>
          );
        }
        return null;
      })()}

      {/* Home visits booked for this doctor (hidden when there are none) */}
      <HomeVisitsPanel
        onOpenEncounter={async (encounterId) => {
          const list = await loadRoomEncounters();
          const enc = list.find((e) => e.id === encounterId);
          if (enc) {
            handleSelectEncounter(enc);
            document.getElementById('selected-encounter-panel')?.scrollIntoView({ behavior: 'smooth' });
          } else {
            showToast("The visit is open but isn't in today's list — it was started on another day", 'warning');
          }
        }}
      />

      {/* Row 1: Three info cards side by side */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-6 items-stretch">
          {/* Active Patients */}
          <div className="flex">
            <div className="bg-ds-surface rounded-ds-card shadow-ds-card border border-ds-border overflow-hidden max-h-72 w-full flex flex-col">
              <div className="px-4 py-3 border-b border-ds-border">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <svg className="w-4 h-4 text-ds-text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                    </svg>
                    <h2 className="text-[11px] font-semibold text-ds-text-muted uppercase tracking-wider">Active Patients</h2>
                  </div>
                  {roomEncounters.filter(e => e.status !== 'cancelled' && e.status !== 'discharged' && e.status !== 'completed').length > 0 && (
                    <span className="px-2 py-0.5 bg-ds-accent-soft text-ds-accent-text text-xs font-bold rounded-full tabular-nums">
                      {roomEncounters.filter(e => e.status !== 'cancelled' && e.status !== 'discharged' && e.status !== 'completed').length}
                    </span>
                  )}
                </div>
              </div>
              <div className="max-h-56 overflow-y-auto">
                {roomEncounters.length > 0 ? (
                  <div className="divide-y divide-ds-border">
                    {roomEncounters
                      .filter(e => e.status !== 'cancelled')
                      .sort((a, b) => {
                        const order: Record<string, number> = { with_doctor: 0, ready_for_doctor: 1, in_room: 2, checked_in: 3, completed: 4, discharged: 5 };
                        return (order[a.status || ''] ?? 3) - (order[b.status || ''] ?? 3);
                      })
                      .map((enc) => {
                        const isCompleted = enc.status === 'discharged' || enc.status === 'completed';
                        const isWithDoctor = enc.status === 'with_doctor';
                        const isWaiting = enc.status === 'ready_for_doctor';
                        const isInRoom = !!enc.room_number && !isWithDoctor && !isWaiting && !isCompleted;
                        const statusLabel = isCompleted ? 'Done' : enc.is_home_visit ? 'Home visit' : isWithDoctor ? 'With you' : isWaiting ? 'Waiting' : isInRoom ? 'In room' : enc.status === 'checked_in' ? 'Checked in' : (enc.status?.replace(/_/g, ' ') || '');
                        const dotColor = isWithDoctor ? 'bg-ds-accent' : isWaiting ? 'bg-ds-warning animate-pulse' : isInRoom ? 'bg-ds-success' : isCompleted ? 'bg-ds-border-control' : 'bg-ds-border-control';
                        return (
                          <button
                            key={enc.id}
                            onClick={() => { handleSelectEncounter(enc); document.getElementById('selected-encounter-panel')?.scrollIntoView({ behavior: 'smooth' }); }}
                            className="min-h-ds-touch w-full text-left px-4 py-2.5 hover:bg-ds-subtle transition-colors"
                          >
                            <div className="flex items-center gap-2">
                              <span className={`w-2 h-2 rounded-full flex-shrink-0 ${dotColor}`} />
                              <span className="text-sm font-semibold text-ds-text truncate">{enc.patient_name}</span>
                              {enc.is_home_visit ? (
                                <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-ds-accent-soft text-ds-accent-text flex-shrink-0">
                                  Home
                                </span>
                              ) : enc.room_number && (
                                <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-ds-subtle text-ds-text-secondary flex-shrink-0">
                                  Rm {enc.room_number}
                                </span>
                              )}
                              <span className={`ml-auto text-[10px] font-medium flex-shrink-0 ${
                                isWithDoctor ? 'text-ds-accent-text' : isWaiting ? 'text-ds-warning-text' : isInRoom ? 'text-ds-success-text' : 'text-ds-text-muted'
                              }`}>{statusLabel}</span>
                            </div>
                            {enc.chief_complaint && (
                              <p className="text-xs text-ds-text-muted mt-0.5 ml-4 truncate">{enc.chief_complaint}</p>
                            )}
                          </button>
                        );
                      })}
                  </div>
                ) : (
                  <div className="p-6 text-center text-ds-text-muted">
                    <p className="text-sm">No patients assigned today</p>
                  </div>
                )}
              </div>
            </div>
          </div>
          {/* New Results — completed lab/imaging results ready for doctor review */}
          <div className="flex">
            <div className="bg-ds-surface rounded-ds-card shadow-ds-card border border-ds-border overflow-hidden max-h-72 w-full flex flex-col">
              <div className="px-4 py-3 border-b border-ds-border">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <svg className="w-4 h-4 text-ds-accent-text" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    <h2 className="text-[11px] font-semibold text-ds-text-muted uppercase tracking-wider">
                      New Results
                    </h2>
                    <span className="text-[9px] text-ds-text-muted normal-case tracking-normal">Lab &amp; imaging results to review</span>
                  </div>
                  <span className={`px-2 py-0.5 text-xs font-bold rounded-full tabular-nums ${
                    (labAlerts.length + imagingAlerts.length) > 0
                      ? 'bg-ds-warning-soft text-ds-warning-text'
                      : 'bg-ds-subtle text-ds-text-muted'
                  }`}>
                    {labAlerts.length + imagingAlerts.length}
                  </span>
                </div>
              </div>

              {/* Alert Tabs */}
              <div className="flex border-b border-ds-border">
                <button
                  onClick={() => setAlertsTab('lab')}
                  className={`min-h-ds-touch flex-1 px-3 py-2 text-xs font-semibold transition-colors ${
                    alertsTab === 'lab'
                      ? 'text-ds-warning-text border-b-2 border-ds-warning bg-ds-warning-soft'
                      : 'text-ds-text-muted hover:text-ds-text'
                  }`}
                >
                  Lab ({labAlerts.length})
                </button>
                <button
                  onClick={() => setAlertsTab('imaging')}
                  className={`min-h-ds-touch flex-1 px-3 py-2 text-xs font-semibold transition-colors ${
                    alertsTab === 'imaging'
                      ? 'text-ds-warning-text border-b-2 border-ds-warning bg-ds-warning-soft'
                      : 'text-ds-text-muted hover:text-ds-text'
                  }`}
                >
                  Imaging ({imagingAlerts.length})
                </button>
              </div>

              {/* Alert Content */}
              <div className="max-h-[250px] overflow-y-auto">
                {alertsTab === 'lab' && olderUnreviewedLabs > 0 && (
                  <p className="px-3 py-2 text-xs text-ds-warning-text bg-ds-warning-soft border-b border-ds-warning-border">
                    {olderUnreviewedLabs} older result{olderUnreviewedLabs > 1 ? 's' : ''} (over 30 days) still not reviewed — open the patient's chart to review.
                  </p>
                )}
                {alertsTab === 'lab' && (
                  <>
                    {labAlerts.length === 0 ? (
                      <div className="p-4 text-center text-ds-text-muted text-sm">
                        No new lab results
                      </div>
                    ) : (
                      <div className="divide-y divide-ds-border">
                        {labAlerts.map((alert) => (
                          <div
                            key={alert.id}
                            ref={alert.id === highlightAlertId ? highlightRef : undefined}
                            onClick={() => setOpenedLabResult({
                              id: alert.id,
                              test_name: alert.test_name,
                              test_code: alert.test_code,
                              path_no: alert.path_no,
                              patient_name: alert.patient_name,
                              patient_number: alert.patient_number,
                              priority: alert.priority,
                              status: alert.status,
                              ordered_date: alert.ordered_date,
                              result_date: alert.result_date || alert.completed_date,
                              result: alert.result || alert.results,
                              result_document_id: alert.result_document_id ?? null,
                              result_document_name: alert.result_document_name ?? null,
                              room_number: alert.room_number,
                            })}
                            className={`px-4 py-3 transition-colors cursor-pointer ${
                              alert.id === highlightAlertId ? 'bg-ds-warning-soft ring-2 ring-ds-warning' : 'hover:bg-ds-warning-soft'
                            }`}
                            title="Open lab result"
                          >
                            <div className="flex justify-between items-start">
                              <div>
                                <div className="font-semibold text-ds-text text-sm">{alert.test_name}</div>
                                <div className="text-xs text-ds-text-muted">{alert.patient_name}</div>
                                {alert.room_number && (
                                  <span className="text-xs text-ds-accent-text">Room {alert.room_number}</span>
                                )}
                              </div>
                              <span className={`px-2 py-0.5 text-xs font-medium rounded ${
                                alert.priority === 'stat' ? 'bg-ds-critical-soft text-ds-critical-text' :
                                alert.priority === 'urgent' ? 'bg-ds-warning-soft text-ds-warning-text' :
                                'bg-ds-success-soft text-ds-success-text'
                              }`}>
                                {alert.status}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {alertsTab === 'imaging' && (
                  <>
                    {imagingAlerts.length === 0 ? (
                      <div className="p-4 text-center text-ds-text-muted text-sm">
                        No new imaging results
                      </div>
                    ) : (
                      <div className="divide-y divide-ds-border">
                        {imagingAlerts.map((alert) => (
                          <div
                            key={alert.id}
                            ref={alert.id === highlightAlertId ? highlightRef : undefined}
                            className={`px-4 py-3 transition-colors ${
                              alert.id === highlightAlertId ? 'bg-ds-warning-soft ring-2 ring-ds-warning' : 'hover:bg-ds-warning-soft'
                            }`}
                          >
                            <div className="flex justify-between items-start">
                              <div>
                                <div className="font-semibold text-ds-text text-sm">
                                  {alert.imaging_type}
                                  {alert.body_part ? ` — ${alert.body_part}` : ''}
                                </div>
                                <div className="text-xs text-ds-text-muted">{alert.patient_name}</div>
                                {alert.room_number && (
                                  <span className="text-xs text-ds-accent-text">Room {alert.room_number}</span>
                                )}
                              </div>
                              <span className={`px-2 py-0.5 text-xs font-medium rounded ${
                                alert.priority === 'stat' ? 'bg-ds-critical-soft text-ds-critical-text' :
                                alert.priority === 'urgent' ? 'bg-ds-warning-soft text-ds-warning-text' :
                                'bg-ds-success-soft text-ds-success-text'
                              }`}>
                                {alert.status}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

              </div>
            </div>

          </div>
          {/* To Sign — unsigned SOAP notes + verbal orders needing co-signature */}
          <div className="flex">
            {(unsignedNotes.length + pendingLabs.length + pendingImaging.length + pendingRx.length > 0) ? (
              <div className="bg-ds-surface rounded-ds-card shadow-ds-card border border-ds-border overflow-hidden max-h-72 w-full flex flex-col">
                <div className="px-4 py-3 border-b border-ds-border">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <svg className="w-4 h-4 text-ds-warning-text" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                      <h2 className="text-[11px] font-semibold text-ds-text-muted uppercase tracking-wider">To Sign</h2>
                      <span className="text-[9px] text-ds-text-muted normal-case tracking-normal">SOAP notes &amp; verbal orders</span>
                    </div>
                    <span className="px-2 py-0.5 bg-ds-warning-soft text-ds-warning-text text-xs font-bold rounded-full tabular-nums">
                      {unsignedNotes.length + pendingLabs.length + pendingImaging.length + pendingRx.length}
                    </span>
                  </div>
                </div>

                {/* Tabs */}
                <div className="flex border-b border-ds-border">
                  <button
                    onClick={() => setDelinquentTab('unsigned')}
                    className={`min-h-ds-touch flex-1 px-2 py-2 text-xs font-semibold transition-colors ${
                      delinquentTab === 'unsigned'
                        ? 'text-ds-warning-text border-b-2 border-ds-warning bg-ds-warning-soft'
                        : 'text-ds-text-muted hover:text-ds-text'
                    }`}
                  >
                    SOAP ({unsignedNotes.length})
                  </button>
                  <button
                    onClick={() => setDelinquentTab('labs')}
                    className={`min-h-ds-touch flex-1 px-2 py-2 text-xs font-semibold transition-colors ${
                      delinquentTab === 'labs'
                        ? 'text-ds-warning-text border-b-2 border-ds-warning bg-ds-warning-soft'
                        : 'text-ds-text-muted hover:text-ds-text'
                    }`}
                  >
                    Lab Orders ({pendingLabs.length})
                  </button>
                  <button
                    onClick={() => setDelinquentTab('imaging')}
                    className={`min-h-ds-touch flex-1 px-2 py-2 text-xs font-semibold transition-colors ${
                      delinquentTab === 'imaging'
                        ? 'text-ds-warning-text border-b-2 border-ds-warning bg-ds-warning-soft'
                        : 'text-ds-text-muted hover:text-ds-text'
                    }`}
                  >
                    Imaging Orders ({pendingImaging.length})
                  </button>
                  <button
                    onClick={() => setDelinquentTab('rx')}
                    className={`min-h-ds-touch flex-1 px-2 py-2 text-xs font-semibold transition-colors ${
                      delinquentTab === 'rx'
                        ? 'text-ds-warning-text border-b-2 border-ds-warning bg-ds-warning-soft'
                        : 'text-ds-text-muted hover:text-ds-text'
                    }`}
                  >
                    Rx Orders ({pendingRx.length})
                  </button>
                </div>

                {/* Content */}
                <div className="max-h-[250px] overflow-y-auto">
                  {delinquentTab === 'unsigned' && (
                    <>
                      {unsignedNotes.length === 0 ? (
                        <div className="p-4 text-center text-ds-text-muted text-sm">No unsigned notes</div>
                      ) : (
                        <div className="divide-y divide-ds-border">
                          {unsignedNotes.map((note) => (
                            <div key={note.id} className="px-4 py-3 hover:bg-ds-warning-soft transition-colors flex items-center justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="text-sm font-semibold text-ds-text truncate">{note.patient_name}</div>
                                <div className="text-xs text-ds-text-muted truncate">
                                  {note.encounter_number} &middot; {new Date(note.encounter_date).toLocaleDateString()}
                                  {note.chief_complaint ? ` — ${note.chief_complaint}` : ''}
                                </div>
                              </div>
                              <button
                                onClick={() => handleReviewUnsignedNote(note)}
                                className="min-h-ds-touch px-3 py-1.5 bg-ds-warning text-white dark:text-ds-canvas text-xs font-bold rounded-lg hover:bg-ds-warning/90 transition-colors flex-shrink-0"
                              >
                                Review &amp; Sign
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}

                  {delinquentTab === 'labs' && (
                    <>
                      {pendingLabs.length === 0 ? (
                        <div className="p-4 text-center text-ds-text-muted text-sm">No pending lab orders</div>
                      ) : (
                        <div className="divide-y divide-ds-border">
                          {pendingLabs.map((lab) => (
                            <div key={lab.id} className="px-4 py-3 hover:bg-ds-subtle transition-colors">
                              <div className="flex justify-between items-start">
                                <div>
                                  <div className="font-semibold text-ds-text text-sm">{lab.test_name}</div>
                                  <div className="text-xs text-ds-text-muted">{lab.patient_name}</div>
                                </div>
                                <span className={`px-2 py-0.5 text-xs font-medium rounded ${
                                  lab.priority === 'stat' ? 'bg-ds-critical-soft text-ds-critical-text' :
                                  lab.priority === 'urgent' ? 'bg-ds-warning-soft text-ds-warning-text' :
                                  'bg-ds-subtle text-ds-text-secondary'
                                }`}>
                                  {lab.status}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}

                  {delinquentTab === 'imaging' && (
                    <>
                      {pendingImaging.length === 0 ? (
                        <div className="p-4 text-center text-ds-text-muted text-sm">No pending imaging orders</div>
                      ) : (
                        <div className="divide-y divide-ds-border">
                          {pendingImaging.map((img) => (
                            <div key={img.id} className="px-4 py-3 hover:bg-ds-subtle transition-colors">
                              <div className="flex justify-between items-start">
                                <div>
                                  <div className="font-semibold text-ds-text text-sm">
                                    {img.imaging_type}{img.body_part ? ` — ${img.body_part}` : ''}
                                  </div>
                                  <div className="text-xs text-ds-text-muted">{img.patient_name}</div>
                                </div>
                                <span className={`px-2 py-0.5 text-xs font-medium rounded ${
                                  img.priority === 'stat' ? 'bg-ds-critical-soft text-ds-critical-text' :
                                  img.priority === 'urgent' ? 'bg-ds-warning-soft text-ds-warning-text' :
                                  'bg-ds-subtle text-ds-text-secondary'
                                }`}>
                                  {img.status}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}

                  {delinquentTab === 'rx' && (
                    <>
                      {pendingRx.length === 0 ? (
                        <div className="p-4 text-center text-ds-text-muted text-sm">No pending prescriptions</div>
                      ) : (
                        <div className="divide-y divide-ds-border">
                          {pendingRx.map((rx) => (
                            <div key={rx.id} className="px-4 py-3 hover:bg-ds-subtle transition-colors">
                              <div className="flex justify-between items-start">
                                <div>
                                  <div className="font-semibold text-ds-text text-sm">{rx.medication_name}</div>
                                  <div className="text-xs text-ds-text-muted">{rx.patient_name}</div>
                                </div>
                                <span className={`px-2 py-0.5 text-xs font-medium rounded ${
                                  rx.status === 'ordered' ? 'bg-ds-subtle text-ds-text-secondary' :
                                  'bg-ds-accent-soft text-ds-accent-text'
                                }`}>
                                  {rx.status}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="bg-ds-surface rounded-ds-card shadow-ds-card border border-ds-border overflow-hidden max-h-72 w-full flex flex-col">
                <div className="px-4 py-3 border-b border-ds-border">
                  <div className="flex items-center gap-2">
                    <svg className="w-4 h-4 text-ds-text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <h2 className="text-[11px] font-semibold text-ds-text-muted uppercase tracking-wider">To Sign</h2>
                  </div>
                </div>
                <div className="p-4 text-center text-sm text-ds-text-muted">All notes signed, no pending orders</div>
              </div>
            )}
          </div>
      </div>

            {/* Claims Review Section */}
            {pendingClaims.length > 0 && (
              <div className="bg-ds-surface rounded-ds-card shadow-ds-card border border-ds-border overflow-hidden mt-4">
                <div className="bg-gradient-to-r from-ds-warning to-ds-warning px-4 py-3 dark:from-ds-warning-soft dark:to-ds-warning-soft">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      <h2 className="text-sm font-semibold text-white">Claims Pending Review</h2>
                    </div>
                    <span className="px-2.5 py-1 bg-ds-surface text-ds-warning-text text-xs font-bold rounded-full">
                      {pendingClaims.length}
                    </span>
                  </div>
                </div>
                <div className="max-h-[200px] overflow-y-auto divide-y divide-ds-border">
                  {pendingClaims.map((claim) => (
                    <div key={claim.id} className="px-4 py-3 hover:bg-ds-warning-soft transition-colors cursor-pointer" onClick={() => handleReviewClaim(claim)}>
                      <div className="flex justify-between items-start">
                        <div>
                          <div className="font-semibold text-ds-text text-sm">{claim.claim_number}</div>
                          <div className="text-xs text-ds-text-secondary">{claim.patient_name}</div>
                          <div className="text-xs text-ds-text-muted">{claim.insurance_provider_name}</div>
                        </div>
                        <div className="text-right">
                          <div className="font-bold text-ds-text text-sm">GHS {parseFloat(claim.total_charged || 0).toFixed(2)}</div>
                          <button className="text-xs text-ds-warning-text font-medium hover:underline">Review</button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Signature status shown inline when a patient is selected and SOAP is signed */}
            {selectedEncounter && soapSigned && (
              <div className="mt-4 flex items-center gap-3 p-3 bg-ds-success-soft rounded-ds-card border border-ds-success/30">
                <svg className="w-5 h-5 text-ds-success-text flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-ds-success-text">
                    SOAP signed — {selectedEncounter.patient_name}
                  </div>
                  <div className="text-xs text-ds-success-text">
                    {soapSignedBy ? `By ${soapSignedBy}` : 'Signed'}
                    {soapSignedAt ? ` · ${soapSignedAt}` : ''}
                  </div>
                </div>
              </div>
            )}

      {/* Row 2: Patient Workspace with folder tabs */}
      <div id="selected-encounter-panel" className="mt-2">
        {/* Active Patients Header + Folder Tabs */}
        {roomEncounters.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-ds-text">Active Patients Today</h2>
                <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-ds-accent-soft text-ds-accent-text">
                  {roomEncounters.filter(e => e.status !== 'cancelled' && e.status !== 'discharged' && e.status !== 'completed').length} in care
                </span>
              </div>
              <div className="flex items-center gap-3 text-[10px] text-ds-text-muted">
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-ds-accent"></span> With you</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-ds-warning"></span> Waiting</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-ds-success"></span> In room</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-ds-border-control"></span> Done</span>
              </div>
            </div>
            <div className="flex items-end gap-1 overflow-x-auto pb-0 -mb-px">
              {roomEncounters
                .filter(e => e.status !== 'cancelled')
                .sort((a, b) => {
                  if (a.room_number && !b.room_number) return -1;
                  if (!a.room_number && b.room_number) return 1;
                  return 0;
                })
                .map((enc) => {
                const isSelected = selectedEncounter?.id === enc.id;
                const hasRoom = !!enc.room_number;
                const isCompleted = enc.status === 'discharged' || enc.status === 'completed';
                const isWithDoctor = enc.status === 'with_doctor';
                const isWaiting = enc.status === 'ready_for_doctor';
                // Vibrant color scheme based on status
                const tabColor = isSelected
                  ? 'bg-ds-surface text-ds-text border-ds-border-control shadow-ds-card relative z-10 ring-1 ring-ds-focus-ring/30'
                  : isCompleted
                  ? 'bg-ds-subtle text-ds-text-muted border-ds-border hover:bg-ds-subtle'
                  : isWithDoctor
                  ? 'bg-ds-accent-soft text-ds-accent-text border-ds-accent/30 hover:bg-ds-accent-soft'
                  : isWaiting
                  ? 'bg-ds-warning-soft text-ds-warning-text border-ds-warning-border hover:bg-ds-warning-soft'
                  : hasRoom
                  ? 'bg-ds-success-soft text-ds-success-text border-ds-success/50 hover:bg-ds-success-soft'
                  : 'bg-ds-subtle text-ds-text-muted border-ds-border border-dashed hover:bg-ds-subtle';
                return (
                <button
                  key={enc.id}
                  onClick={() => handleSelectEncounter(enc)}
                  className={`min-h-ds-touch px-4 py-2.5 text-sm font-semibold rounded-t-lg border border-b-0 transition-all whitespace-nowrap flex items-center gap-2 ${tabColor}`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${
                    isWithDoctor ? 'bg-ds-accent' :
                    isWaiting ? 'bg-ds-warning animate-pulse' :
                    isCompleted ? 'bg-ds-border-control' :
                    hasRoom ? 'bg-ds-success' :
                    'bg-ds-border-control'
                  }`} />
                  <span>{enc.patient_name}</span>
                  {hasRoom && (
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      isSelected ? 'bg-ds-accent-soft text-ds-accent-text' :
                      isWithDoctor ? 'bg-ds-accent-soft text-ds-accent-text' :
                      isWaiting ? 'bg-ds-warning-soft text-ds-warning-text' :
                      'bg-ds-success-soft text-ds-success-text'
                    }`}>Rm {enc.room_number}</span>
                  )}
                  {!hasRoom && !isCompleted && <span className="text-[10px] text-ds-text-muted italic">No room</span>}
                  {isCompleted && <span className="text-[10px] px-1.5 py-0.5 rounded bg-ds-subtle text-ds-text-muted">Done</span>}
                </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Patient Content */}
        {selectedEncounter ? (
          <div className="bg-ds-surface rounded-b-ds-card rounded-tr-xl shadow-ds-card border border-ds-border p-6 space-y-4">
                <PatientStickyBar
                  watch={patientHeaderRef}
                  name={selectedEncounter.patient_name}
                  age={selectedEncounter.date_of_birth ? calculateAge(selectedEncounter.date_of_birth) : undefined}
                  sex={selectedEncounter.gender}
                  patientNumber={selectedEncounter.patient_number}
                  encounterNumber={selectedEncounter.encounter_number}
                  allergies={selectedEncounter.allergies_list?.length
                    ? selectedEncounter.allergies_list.map((a) => a.allergen).join(', ')
                    : selectedEncounter.patient_allergies || null}
                />
                {/* Patient Info */}
                <div className="pb-4 border-b border-ds-border">
                  <div className="flex justify-between items-start mb-4 gap-4 flex-wrap">
                    <div>
                      <h2 ref={patientHeaderRef} className="text-3xl font-bold text-ds-text mb-2">
                        {selectedEncounter.patient_name}
                        {selectedEncounter.date_of_birth && (
                          <span className="text-lg font-normal text-ds-text-muted ml-2">
                            {calculateAge(selectedEncounter.date_of_birth)}
                            {selectedEncounter.gender && <span className="ml-1">· {selectedEncounter.gender}</span>}
                          </span>
                        )}
                      </h2>
                      <div className="flex flex-wrap items-center gap-3 mt-2 text-xs">
                        <span className="text-ds-text-muted">
                          <span className="font-semibold text-ds-text-muted uppercase tracking-wider mr-1">Patient #</span>
                          <span className="font-mono text-ds-text-secondary">{selectedEncounter.patient_number}</span>
                        </span>
                        <span className="text-ds-text-muted">·</span>
                        <span className="text-ds-text-muted">
                          <span className="font-semibold text-ds-text-muted uppercase tracking-wider mr-1">Encounter</span>
                          <span className="font-mono text-ds-text-secondary">{selectedEncounter.encounter_number}</span>
                        </span>
                        {(selectedEncounter.room_name || selectedEncounter.room_number) && (
                          <>
                            <span className="text-ds-text-muted">·</span>
                            <span className="inline-flex items-center px-2 py-0.5 bg-ds-success-soft text-ds-success-text text-xs font-semibold rounded">
                              {selectedEncounter.room_name || `Room ${selectedEncounter.room_number}`}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        to="/messages"
                        className="px-3 py-1.5 text-sm bg-ds-surface text-ds-text-secondary border border-ds-border rounded-lg hover:bg-ds-subtle transition-colors font-medium flex items-center gap-1.5"
                        title="Messages"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
                        </svg>
                        Messages
                      </Link>
                      <Link
                        to={`/patients/${selectedEncounter.patient_id}`}
                        className="px-3 py-1.5 text-sm bg-ds-accent text-ds-on-accent rounded-lg hover:bg-ds-accent-hover transition-colors font-medium flex items-center gap-1.5"
                      >
                        View Full Chart
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                        </svg>
                      </Link>
                    </div>
                  </div>
                  <div className="pt-4 mt-4 border-t border-ds-border">
                    <div className="text-[11px] font-semibold text-ds-text-muted uppercase tracking-wider mb-1.5">Today's Visit</div>
                    <div className="text-ds-text text-base">{selectedEncounter.chief_complaint || <span className="text-ds-text-muted italic">Not yet documented</span>}</div>
                  </div>

                  {/* Allergies */}
                  {(selectedEncounter.allergies_list?.length || selectedEncounter.patient_allergies) && (
                    <div className="pt-4 mt-4 border-t border-ds-border">
                      <div className="flex items-center gap-2 text-sm text-ds-text-secondary mb-2">
                        <svg className="w-4 h-4 text-ds-critical-text" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
                        </svg>
                        Allergies
                      </div>
                      {selectedEncounter.allergies_list?.length ? (
                        <div className="flex flex-wrap gap-2">
                          {selectedEncounter.allergies_list.map((a, i) => (
                            <span
                              key={i}
                              className={`px-2 py-1 rounded-lg text-sm font-medium ${
                                a.severity === 'severe' ? 'bg-ds-critical-soft text-ds-critical-text border border-ds-critical-border' :
                                a.severity === 'moderate' ? 'bg-ds-warning-soft text-ds-warning-text border border-ds-warning-border' :
                                'bg-ds-warning-soft text-ds-warning-text border border-ds-warning-border'
                              }`}
                            >
                              {a.allergen}{a.reaction ? ` - ${a.reaction}` : ''}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <div className="bg-ds-critical-soft border border-ds-critical-border rounded-lg p-2 text-sm text-ds-critical-text font-medium">
                          {selectedEncounter.patient_allergies}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Home visit: the doctor records vitals at the house */}
                  {selectedEncounter.is_home_visit && selectedEncounter.status !== 'discharged' && selectedEncounter.status !== 'completed' && (
                    <div className="pt-4 mt-4 border-t border-ds-border">
                      <HomeVisitVitalsForm
                        encounterId={selectedEncounter.id}
                        patientName={selectedEncounter.patient_name}
                        onSaved={loadRoomEncounters}
                      />
                    </div>
                  )}

                  {/* Vital Signs Summary */}
                  {selectedEncounter.vital_signs && (
                    <div className="pt-4 mt-4 border-t border-ds-border">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2 text-sm text-ds-text-secondary">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                          </svg>
                          Vital Signs
                        </div>
                        <button
                          onClick={() => setShowVitalsHistory(true)}
                          className="min-h-ds-touch px-3 py-1.5 bg-ds-accent text-ds-on-accent text-xs font-semibold rounded-lg hover:bg-ds-accent-hover transition-colors flex items-center gap-1"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          View History
                        </button>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="bg-ds-subtle rounded-lg p-3 text-center">
                          <div className="text-xs text-ds-text-muted mb-1">BP</div>
                          <div className="font-bold text-ds-text">
                            {selectedEncounter.vital_signs.blood_pressure_systolic}/{selectedEncounter.vital_signs.blood_pressure_diastolic}
                          </div>
                        </div>
                        <div className="bg-ds-subtle rounded-lg p-3 text-center">
                          <div className="text-xs text-ds-text-muted mb-1">HR</div>
                          <div className="font-bold text-ds-text">
                            {selectedEncounter.vital_signs.heart_rate} <span className="text-xs font-normal">bpm</span>
                          </div>
                        </div>
                        <div className="bg-ds-subtle rounded-lg p-3 text-center">
                          <div className="text-xs text-ds-text-muted mb-1">Temp</div>
                          <div className="font-bold text-ds-text">
                            {selectedEncounter.vital_signs.temperature}°{selectedEncounter.vital_signs.temperature_unit || 'F'}
                          </div>
                        </div>
                        <div className="bg-ds-subtle rounded-lg p-3 text-center">
                          <div className="text-xs text-ds-text-muted mb-1">SpO2</div>
                          <div className="font-bold text-ds-text">
                            {selectedEncounter.vital_signs.oxygen_saturation}%
                          </div>
                        </div>
                        {selectedEncounter.vital_signs.respiratory_rate && (
                          <div className="bg-ds-subtle rounded-lg p-3 text-center">
                            <div className="text-xs text-ds-text-muted mb-1">RR</div>
                            <div className="font-bold text-ds-text">
                              {selectedEncounter.vital_signs.respiratory_rate} <span className="text-xs font-normal">/min</span>
                            </div>
                          </div>
                        )}
                        {selectedEncounter.vital_signs.weight && (
                          <div className="bg-ds-subtle rounded-lg p-3 text-center">
                            <div className="text-xs text-ds-text-muted mb-1">Weight</div>
                            <div className="font-bold text-ds-text">
                              {selectedEncounter.vital_signs.weight} <span className="text-xs font-normal">{selectedEncounter.vital_signs.weight_unit || 'lbs'}</span>
                            </div>
                          </div>
                        )}
                        {selectedEncounter.vital_signs.height && (
                          <div className="bg-ds-subtle rounded-lg p-3 text-center">
                            <div className="text-xs text-ds-text-muted mb-1">Height</div>
                            <div className="font-bold text-ds-text">
                              {selectedEncounter.vital_signs.height} <span className="text-xs font-normal">{selectedEncounter.vital_signs.height_unit || 'in'}</span>
                            </div>
                          </div>
                        )}
                        {(() => {
                          const vs = selectedEncounter.vital_signs;
                          const w = vs.weight;
                          const h = vs.height;
                          if (!w || !h) {
                            return (
                              <div className="bg-ds-subtle rounded-lg p-3 text-center">
                                <div className="text-xs text-ds-text-muted mb-1">BMI</div>
                                <div className="text-sm text-ds-text-muted">No weight/height</div>
                              </div>
                            );
                          }
                          const weightKg = vs.weight_unit === 'kg' ? w : w * 0.453592;
                          const heightM = vs.height_unit === 'cm' ? h / 100 : h * 0.0254;
                          if (!heightM || !weightKg) return null;
                          const bmi = weightKg / (heightM * heightM);
                          const category = bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Normal' : bmi < 30 ? 'Overweight' : 'Obese';
                          const color = bmi < 18.5 ? 'text-ds-warning-text' : bmi < 25 ? 'text-ds-success-text' : bmi < 30 ? 'text-ds-warning-text' : 'text-ds-critical-text';
                          return (
                            <div className="bg-ds-subtle rounded-lg p-3 text-center">
                              <div className="text-xs text-ds-text-muted mb-1">BMI</div>
                              <div className={`font-bold ${color}`}>
                                {bmi.toFixed(1)}
                              </div>
                              <div className={`text-xs ${color}`}>{category}</div>
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  )}
                </div>

                {/* Past Visits — inline history so the doctor needn't leave to search Past Patients */}
                <PastVisitsPanel
                  patientId={selectedEncounter.patient_id}
                  currentEncounterId={selectedEncounter.id}
                />

                {/* AI-suggested tests — history/demographics driven; "Add" stages a
                    real lab order alongside anything typed manually. */}
                <SuggestedTestsPanel
                  patientId={selectedEncounter.patient_id}
                  encounterId={selectedEncounter.id}
                  mode="doctor"
                  alreadyOrdered={[
                    ...encounterLabOrders.filter(o => o.status !== 'cancelled').map(o => o.test_name || ''),
                    ...pendingLabOrders.map(o => o.test_name),
                  ]}
                  onAddOrder={(test) =>
                    setPendingLabOrders(prev => [
                      ...prev,
                      {
                        test_name: test.test_name,
                        test_code: test.test_code,
                        priority: test.priority,
                        notes: test.rationale ? `AI suggestion: ${test.rationale}` : '',
                      },
                    ])
                  }
                />

                {/* Diagnoses */}
                <div
                  id="diagnoses-section"
                  className={`bg-ds-surface rounded-ds-card shadow-ds-card border p-6 ${diagnosisRequired ? 'border-ds-critical ring-2 ring-ds-critical/30' : 'border-ds-border'}`}
                >
                  <div className="flex justify-between items-center mb-4">
                    <div className="flex items-center gap-2">
                      <svg className="w-4 h-4 text-ds-text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                      </svg>
                      <h2 className="text-[11px] font-semibold text-ds-text-muted uppercase tracking-wider">Diagnoses</h2>
                      {encounterDiagnoses.length > 0 && (
                        <span className="px-2 py-0.5 bg-ds-accent-soft text-ds-accent-text text-xs font-bold rounded-full tabular-nums">{encounterDiagnoses.length}</span>
                      )}
                    </div>
                  </div>

                  {diagnosisRequired && encounterDiagnoses.length === 0 && (
                    <div className="mb-4 p-3 bg-ds-critical-soft border border-ds-critical-border rounded-lg">
                      <p className="text-sm font-semibold text-ds-critical-text">A diagnosis is required to close this visit</p>
                      <p className="text-sm text-ds-critical-text mt-1">
                        Every visit needs a recorded diagnosis before it can be closed or the patient sent back to the
                        nurse. Add one below, then complete the visit. Including the ICD-10 code speeds up insurer
                        payment.
                      </p>
                    </div>
                  )}

                  {/* Current Diagnoses */}
                  {encounterDiagnoses.length > 0 && (
                    <div className="space-y-2 mb-4">
                      {encounterDiagnoses.map((dx) => (
                        <div key={dx.id} className="flex items-center gap-2 p-2 bg-ds-subtle rounded-lg border border-ds-border">
                          <span className={`px-2 py-0.5 rounded text-xs font-bold ${dx.type === 'primary' ? 'bg-ds-accent text-ds-on-accent' : 'bg-ds-border text-ds-text-secondary'}`}>
                            {dx.type}
                          </span>
                          <span className="font-medium text-ds-text flex-1">{dx.diagnosis_description}</span>
                          {dx.diagnosis_code && <span className="text-ds-text-muted text-xs">({dx.diagnosis_code})</span>}
                          <button
                            onClick={async () => {
                              if (!(await confirmDialog({ title: 'Delete diagnosis?', message: `Remove "${dx.diagnosis_description}"?`, variant: 'warning', confirmLabel: 'Delete', cancelLabel: 'Keep' }))) return;
                              try {
                                await apiClient.delete(`/encounters/diagnoses/${dx.id}`);
                                showToast('Diagnosis removed', 'success');
                                if (selectedEncounter) loadEncounterDiagnoses(selectedEncounter.id);
                              } catch { showToast('Failed to delete diagnosis', 'error'); }
                            }}
                            className="p-1 text-ds-text-muted hover:text-ds-critical-text rounded transition-colors"
                            title="Delete diagnosis"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Add Diagnosis Form */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <div className="sm:col-span-5">
                      <AutocompleteInput
                        value={currentDiagnosis.diagnosis_description}
                        onChange={(value) => setCurrentDiagnosis(prev => ({...prev, diagnosis_description: value}))}
                        sectionId="diagnoses"
                        className="w-full px-3 py-2 border border-ds-border-control rounded-lg focus:ring-2 focus:ring-ds-focus-ring bg-ds-surface"
                        placeholder="Diagnosis (e.g., Malaria, Hypertension)"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <input
                        type="text"
                        value={currentDiagnosis.diagnosis_code}
                        onChange={(e) => setCurrentDiagnosis(prev => ({...prev, diagnosis_code: e.target.value}))}
                        className="w-full px-3 py-2 border border-ds-border-control rounded-lg focus:ring-2 focus:ring-ds-focus-ring bg-ds-surface"
                        placeholder="ICD code (optional)"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <AppSelect
                        value={currentDiagnosis.type}
                        onChange={(val) => setCurrentDiagnosis(prev => ({...prev, type: val as 'primary' | 'secondary'}))}
                        options={[
                          { value: 'primary', label: 'Primary' },
                          { value: 'secondary', label: 'Secondary' },
                        ]}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        onClick={handleAddDiagnosis}
                        className="min-h-ds-touch w-full px-4 py-2 bg-ds-accent text-ds-on-accent rounded-lg hover:bg-ds-accent-hover transition-colors font-semibold flex items-center justify-center gap-1"
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                        </svg>
                        Add
                      </button>
                    </div>
                  </div>
                </div>

                {/* Clinical Notes */}
                <div
                  className={
                    clinicalNotesFullscreen
                      ? 'fixed inset-0 z-50 bg-ds-surface p-6 overflow-y-auto'
                      : 'bg-ds-surface rounded-ds-card shadow-ds-card border border-ds-border p-6'
                  }
                >
                  <div className="flex justify-between items-center mb-6">
                    <div className="flex items-center gap-2">
                      <svg className="w-4 h-4 text-ds-text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      <h2 className="text-[11px] font-semibold text-ds-text-muted uppercase tracking-wider">Clinical Notes</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setClinicalNotesFullscreen((v) => !v)}
                      className="min-h-ds-touch inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ds-text-secondary bg-ds-subtle hover:bg-ds-border rounded-lg transition-colors"
                      title={clinicalNotesFullscreen ? 'Exit full screen (Esc)' : 'Open full screen for focus charting'}
                    >
                      {clinicalNotesFullscreen ? (
                        <>
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 9V4.5M9 9H4.5M9 9L3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9h4.5M15 9V4.5M15 9l5.25-5.25M15 15h4.5M15 15v4.5m0-4.5l5.25 5.25" />
                          </svg>
                          Exit Full Screen
                        </>
                      ) : (
                        <>
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15" />
                          </svg>
                          Full Screen
                        </>
                      )}
                    </button>
                  </div>

                  {/* Modern Tabs */}
                  <div className="border-b border-ds-border mb-6">
                    <nav className="flex gap-2 overflow-x-auto" aria-label="Clinical Notes Tabs">
                      <button
                        onClick={() => setClinicalNotesTab('soap')}
                        className={`px-6 py-3 font-semibold text-sm transition-all border-b-2 whitespace-nowrap ${
                          clinicalNotesTab === 'soap'
                            ? 'border-ds-brand-plum text-ds-accent-text bg-ds-accent-soft'
                            : 'border-transparent text-ds-text-secondary hover:text-ds-text hover:border-ds-border-control'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                          </svg>
                          SOAP
                        </div>
                      </button>
                      <button
                        onClick={() => setClinicalNotesTab('doctor')}
                        className={`px-6 py-3 font-semibold text-sm transition-all border-b-2 ${
                          clinicalNotesTab === 'doctor'
                            ? 'border-ds-accent text-ds-accent-text bg-ds-accent-soft'
                            : 'border-transparent text-ds-text-secondary hover:text-ds-text hover:border-ds-border-control'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                          </svg>
                          Doctor's Notes
                        </div>
                      </button>
                      <button
                        onClick={() => setClinicalNotesTab('nurse')}
                        className={`px-6 py-3 font-semibold text-sm transition-all border-b-2 ${
                          clinicalNotesTab === 'nurse'
                            ? 'border-ds-accent text-ds-accent-text bg-ds-accent-soft'
                            : 'border-transparent text-ds-text-secondary hover:text-ds-text hover:border-ds-border-control'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                          </svg>
                          Nurse Notes
                          {(notes.filter(n => n.created_by_role === 'nurse' && n.note_type === 'nurse_general').length + notes.filter(n => n.note_type === 'nurse_to_doctor').length) > 0 && (
                            <span className={`text-ds-on-accent text-xs px-2 py-0.5 rounded-full ${notes.filter(n => n.note_type === 'nurse_to_doctor').length > 0 ? 'bg-ds-accent' : 'bg-ds-accent'}`}>
                              {notes.filter(n => n.created_by_role === 'nurse' && n.note_type === 'nurse_general').length + notes.filter(n => n.note_type === 'nurse_to_doctor').length}
                            </span>
                          )}
                        </div>
                      </button>
                      <button
                        onClick={() => setClinicalNotesTab('instructions')}
                        className={`px-6 py-3 font-semibold text-sm transition-all border-b-2 ${
                          clinicalNotesTab === 'instructions'
                            ? 'border-ds-accent text-ds-accent-text bg-ds-accent-soft'
                            : 'border-transparent text-ds-text-secondary hover:text-ds-text hover:border-ds-border-control'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                          </svg>
                          Nurse Instructions
                        </div>
                      </button>
                      <button
                        onClick={() => setClinicalNotesTab('procedural')}
                        className={`px-6 py-3 font-semibold text-sm transition-all border-b-2 ${
                          clinicalNotesTab === 'procedural'
                            ? 'border-ds-accent text-ds-accent-text bg-ds-accent-soft'
                            : 'border-transparent text-ds-text-secondary hover:text-ds-text hover:border-ds-border-control'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                          </svg>
                          Procedural Notes
                        </div>
                      </button>
                    </nav>
                  </div>

                  {/* Tab Content */}
                  <div className="min-h-[400px] pb-6">
                    {/* SOAP Tab */}
                    {clinicalNotesTab === 'soap' && selectedEncounter && (
                      <div className="-mx-6 space-y-4">
                        {/* Results for this visit — surfaces completed labs
                            and imaging findings inline so the doctor can
                            reference them while charting the SOAP note. */}
                        {(() => {
                          const completedLabs = encounterLabOrders.filter(
                            (o) => o.status === 'completed' && o.results
                          );
                          const completedImaging = encounterImagingOrders.filter(
                            (o) => o.status === 'completed' && (o.results || o.findings)
                          );
                          if (completedLabs.length === 0 && completedImaging.length === 0) {
                            return null;
                          }
                          return (
                            <div className="mx-6 bg-ds-accent-soft border border-ds-accent/30 rounded-lg p-4">
                              <div className="flex items-center gap-2 mb-3">
                                <svg className="w-5 h-5 text-ds-accent-text" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                                </svg>
                                <h4 className="text-sm font-bold text-ds-accent-text">
                                  Results for this visit
                                </h4>
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {completedLabs.length > 0 && (
                                  <div>
                                    <div className="text-xs font-semibold text-ds-accent-text uppercase mb-1.5">
                                      Lab ({completedLabs.length})
                                    </div>
                                    <ul className="space-y-2">
                                      {completedLabs.map((o) => (
                                        <li
                                          key={o.id}
                                          className="bg-ds-surface rounded border border-ds-accent/30 px-2.5 py-2"
                                        >
                                          <div className="text-xs font-semibold text-ds-text mb-1">
                                            {o.test_name}
                                          </div>
                                          <LabResultsInline result={o.results} orderId={o.id} compact />
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                                {completedImaging.length > 0 && (
                                  <div>
                                    <div className="text-xs font-semibold text-ds-accent-text uppercase mb-1.5">
                                      Imaging ({completedImaging.length})
                                    </div>
                                    <ul className="space-y-2">
                                      {completedImaging.map((o) => (
                                        <li
                                          key={o.id}
                                          className="bg-ds-surface rounded border border-ds-accent/30 px-2.5 py-2"
                                        >
                                          <div className="text-xs font-semibold text-ds-text">
                                            {o.imaging_type}
                                            {o.body_part ? ` — ${o.body_part}` : ''}
                                          </div>
                                          <div className="text-xs text-ds-text-secondary whitespace-pre-wrap mt-0.5">
                                            {o.results || o.findings}
                                          </div>
                                          {o.impression && (
                                            <div className="text-xs text-ds-text whitespace-pre-wrap mt-1">
                                              <span className="font-semibold">Impression: </span>{o.impression}
                                            </div>
                                          )}
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                              </div>
                              <p className="text-[11px] text-ds-accent-text mt-2">
                                These results live in the Orders tab — copy anything
                                relevant into the Objective section of your SOAP note.
                              </p>
                            </div>
                          );
                        })()}

                        <HPAccordion
                          key={selectedEncounter.id}
                          encounterId={selectedEncounter.id}
                          patientId={selectedEncounter.patient_id}
                          userRole="doctor"
                          vitalSigns={selectedEncounter.vital_signs}
                          onSign={handleSignSOAP}
                          isSigned={soapSigned}
                          signedAt={soapSignedAt || undefined}
                          signedBy={soapSignedBy || undefined}
                          selfPayTier={selectedEncounter.self_pay_tier ?? null}
                          onTierChange={(newTier) => {
                            // Optimistic update so the button label reflects
                            // the new tier without waiting for a refetch.
                            setSelectedEncounter((prev) =>
                              prev ? { ...prev, self_pay_tier: newTier } : prev
                            );
                          }}
                        />
                      </div>
                    )}

                    {/* Doctor's Notes Tab */}
                    {clinicalNotesTab === 'doctor' && (
                      <div className="space-y-6">
                        <form onSubmit={handleAddDoctorNote} className="bg-gradient-to-r from-ds-accent-soft to-ds-subtle p-6 rounded-ds-card border-2 border-ds-accent/30">
                          <SmartTextArea
                            value={noteContent}
                            onChange={setNoteContent}
                            placeholder="Enter clinical notes... Start typing for medical term suggestions."
                            rows={6}
                            sectionId="assessment"
                            showVoiceDictation={true}
                            label="Add New Doctor's Note"
                            required
                          />
                          <button type="submit" className="mt-4 px-6 py-3 bg-ds-accent text-ds-on-accent rounded-lg hover:bg-ds-accent-hover transition-colors font-semibold shadow-ds-card flex items-center gap-2">
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                            </svg>
                            Add Note
                          </button>
                        </form>

                        {notes.filter(n => n.created_by_role === 'doctor' && n.note_type === 'doctor_general').length > 0 ? (
                          <div>
                            <h3 className="font-bold text-ds-text mb-4 text-lg">Notes</h3>
                            <div className="space-y-3">
                              {notes
                                .filter(n => n.created_by_role === 'doctor' && n.note_type === 'doctor_general')
                                .map((note) => (
                                  <div
                                    key={note.id}
                                    className={`p-4 rounded-ds-card border-2 ${
                                      note.is_signed
                                        ? 'bg-ds-success-soft border-ds-success/50'
                                        : 'bg-ds-surface border-ds-border hover:border-ds-accent/30'
                                    } transition-all shadow-ds-card hover:shadow-ds-overlay`}
                                  >
                                    <div className="flex justify-between items-start mb-2">
                                      <div className="text-xs text-ds-text-secondary font-medium">
                                        {new Date(note.created_at).toLocaleDateString()} - {note.created_by_name} - {note.is_signed ? 'Signed' : 'Unsigned'}
                                      </div>
                                      <div className="flex gap-2">
                                        {!note.is_signed && (
                                          <button
                                            onClick={() => handleSignNote(note.id)}
                                            className="min-h-ds-touch text-xs bg-ds-success text-white dark:text-ds-canvas px-3 py-1 rounded-full hover:bg-ds-success/90 font-semibold transition-colors"
                                          >
                                            Sign Note
                                          </button>
                                        )}
                                        {note.is_signed && (
                                          <span className="text-xs bg-ds-success text-white dark:text-ds-canvas px-3 py-1 rounded-full font-semibold flex items-center gap-1">
                                            <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                                              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                                            </svg>
                                            SIGNED
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                    <div className="text-sm text-ds-text whitespace-pre-wrap">{note.content}</div>
                                  </div>
                                ))}
                            </div>
                          </div>
                        ) : (
                          <div className="text-center py-12 text-ds-text-muted">
                            <svg className="w-16 h-16 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                            <p className="text-lg font-medium">No doctor's notes yet</p>
                            <p className="text-sm mt-1">Add your first clinical note above</p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Nurse Notes Tab */}
                    {clinicalNotesTab === 'nurse' && (
                      <div className="space-y-6">
                        {/* Nurse Messages to Doctor - highlighted section */}
                        {notes.filter(n => n.note_type === 'nurse_to_doctor').length > 0 && (
                          <div className="bg-gradient-to-r from-ds-subtle to-ds-subtle p-4 rounded-ds-card border-2 border-ds-border">
                            <h3 className="font-bold text-ds-brand-plum mb-3 flex items-center gap-2">
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
                              </svg>
                              Messages from Nurse ({notes.filter(n => n.note_type === 'nurse_to_doctor').length})
                            </h3>
                            <div className="space-y-3">
                              {notes
                                .filter(n => n.note_type === 'nurse_to_doctor')
                                .map((note) => (
                                  <div
                                    key={note.id}
                                    className="p-4 rounded-ds-card bg-ds-surface border-2 border-ds-border shadow-ds-card"
                                  >
                                    <div className="flex justify-between items-start mb-2">
                                      <div className="text-xs text-ds-brand-plum font-semibold">
                                        {note.created_by_name} - {new Date(note.created_at).toLocaleString()}
                                      </div>
                                      <span className="text-xs bg-ds-accent text-ds-on-accent px-2 py-1 rounded-full font-medium flex items-center gap-1">
                                        <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                                          <path fillRule="evenodd" d="M18 10c0 3.866-3.582 7-8 7a8.841 8.841 0 01-4.083-.98L2 17l1.338-3.123C2.493 12.767 2 11.434 2 10c0-3.866 3.582-7 8-7s8 3.134 8 7zM7 9H5v2h2V9zm8 0h-2v2h2V9zM9 9h2v2H9V9z" clipRule="evenodd" />
                                        </svg>
                                        MESSAGE
                                      </span>
                                    </div>
                                    <div className="text-sm text-ds-text whitespace-pre-wrap">{note.content}</div>
                                  </div>
                                ))}
                            </div>
                          </div>
                        )}

                        {/* Nurse Clinical Notes */}
                        {notes.filter(n => n.created_by_role === 'nurse' && n.note_type === 'nurse_general').length > 0 ? (
                          <>
                            <h3 className="font-bold text-ds-text mb-4 text-lg">Nurse Clinical Notes</h3>
                            <div className="space-y-3">
                              {notes
                                .filter(n => n.created_by_role === 'nurse' && n.note_type === 'nurse_general')
                                .map((note) => (
                                  <div
                                    key={note.id}
                                    className="p-4 rounded-ds-card bg-ds-accent-soft border-2 border-ds-accent/30 shadow-ds-card hover:shadow-ds-overlay transition-all"
                                  >
                                    <div className="flex justify-between items-start mb-2">
                                      <div className="text-xs text-ds-accent-text font-semibold">
                                        {note.created_by_name} - {new Date(note.created_at).toLocaleString()}
                                      </div>
                                      <span className="text-xs bg-ds-accent text-ds-on-accent px-2 py-1 rounded-full font-medium">
                                        NURSE NOTE
                                      </span>
                                    </div>
                                    <div className="text-sm text-ds-text whitespace-pre-wrap">{note.content}</div>
                                  </div>
                                ))}
                            </div>
                          </>
                        ) : notes.filter(n => n.note_type === 'nurse_to_doctor').length === 0 ? (
                          <div className="text-center py-12 text-ds-text-muted">
                            <svg className="w-16 h-16 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                            </svg>
                            <p className="text-lg font-medium">No nurse notes or messages yet</p>
                            <p className="text-sm mt-1">Nurses will add notes and messages during patient care</p>
                          </div>
                        ) : null}
                      </div>
                    )}

                    {/* Nurse Instructions Tab */}
                    {clinicalNotesTab === 'instructions' && (
                      <div className="space-y-6">
                        <form onSubmit={handleAddNurseNote} className="bg-gradient-to-r from-ds-subtle to-ds-accent-soft p-6 rounded-ds-card border-2 border-ds-border">
                          <SmartTextArea
                            value={nurseNoteContent}
                            onChange={setNurseNoteContent}
                            placeholder="Enter instructions, orders, or tasks for the nurse..."
                            rows={6}
                            sectionId="plan"
                            showVoiceDictation={true}
                            label="Add Instructions for Nurse"
                            required
                          />
                          <button type="submit" className="mt-4 px-6 py-3 bg-ds-accent text-ds-on-accent rounded-lg hover:bg-ds-brand-plum/90 transition-colors font-semibold shadow-ds-card flex items-center gap-2">
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                            </svg>
                            Send Instructions
                          </button>
                        </form>

                        {notes.filter(n => n.note_type === 'doctor_to_nurse').length > 0 && (
                          <div>
                            <h3 className="font-bold text-ds-text mb-4 text-lg">Sent Instructions</h3>
                            <div className="space-y-3">
                              {notes
                                .filter(n => n.note_type === 'doctor_to_nurse')
                                .map((note) => (
                                  <div
                                    key={note.id}
                                    className="p-4 rounded-ds-card bg-ds-accent-soft border-2 border-ds-border shadow-ds-card"
                                  >
                                    <div className="text-xs text-ds-brand-plum font-medium mb-2">
                                      Sent {new Date(note.created_at).toLocaleString()}
                                    </div>
                                    <div className="text-sm text-ds-text whitespace-pre-wrap">{note.content}</div>
                                  </div>
                                ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Procedural Notes Tab */}
                    {clinicalNotesTab === 'procedural' && (
                      <div className="space-y-6">
                        <form onSubmit={handleAddProceduralNote} className="bg-gradient-to-r from-ds-subtle to-ds-subtle p-6 rounded-ds-card border-2 border-ds-border-control">
                          <SmartTextArea
                            value={proceduralNoteContent}
                            onChange={setProceduralNoteContent}
                            placeholder="Document procedures performed, technique, findings, complications..."
                            rows={6}
                            sectionId="physical_exam"
                            showVoiceDictation={true}
                            label="Add Procedural Note"
                            required
                          />
                          <button type="submit" className="mt-4 px-6 py-3 bg-ds-text-secondary text-ds-canvas rounded-lg hover:bg-ds-text transition-colors font-semibold shadow-ds-card flex items-center gap-2">
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                            </svg>
                            Add Procedural Note
                          </button>
                        </form>

                        {notes.filter(n => n.note_type === 'doctor_procedural').length > 0 ? (
                          <div>
                            <h3 className="font-bold text-ds-text mb-4 text-lg">Procedural Notes</h3>
                            <div className="space-y-3">
                              {notes
                                .filter(n => n.note_type === 'doctor_procedural')
                                .map((note) => (
                                  <div
                                    key={note.id}
                                    className="p-4 rounded-ds-card bg-ds-subtle border-2 border-ds-border shadow-ds-card hover:shadow-ds-overlay transition-all"
                                  >
                                    <div className="text-xs text-ds-text-secondary font-medium mb-2">
                                      {note.created_by_name} - {new Date(note.created_at).toLocaleString()}
                                    </div>
                                    <div className="text-sm text-ds-text whitespace-pre-wrap">{note.content}</div>
                                  </div>
                                ))}
                            </div>
                          </div>
                        ) : (
                          <div className="text-center py-12 text-ds-text-muted">
                            <svg className="w-16 h-16 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                            </svg>
                            <p className="text-lg font-medium">No procedural notes yet</p>
                            <p className="text-sm mt-1">Document procedures as they are performed</p>
                          </div>
                        )}
                      </div>
                    )}

                  </div>
                </div>
              {/* Orders & Actions — integrated into patient tab */}
              <div className="border-t border-ds-border pt-6 mt-4">
                  <div className="flex justify-between items-center mb-5">
                    <h3 className="text-[11px] font-semibold text-ds-text-muted uppercase tracking-wider flex items-center gap-2">
                      <svg className="w-4 h-4 text-ds-text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                      </svg>
                      Orders & Actions
                    </h3>
                    {(pendingLabOrders.length + pendingImagingOrders.length + pendingPharmacyOrders.length) > 0 && (
                      <span className="px-3 py-1 bg-ds-accent-soft text-ds-accent-text text-xs font-bold rounded-full">
                        {pendingLabOrders.length + pendingImagingOrders.length + pendingPharmacyOrders.length} Pending
                      </span>
                    )}
                  </div>

                  {/* Order Type Tabs */}
                  <div className="flex border-b border-ds-border mb-4 gap-1">
                    {([
                      { id: 'lab' as const, label: 'Lab Tests', count: pendingLabOrders.length },
                      { id: 'imaging' as const, label: 'Imaging', count: pendingImagingOrders.length },
                      { id: 'pharmacy' as const, label: 'Pharmacy', count: pendingPharmacyOrders.length },
                      { id: 'actions' as const, label: 'Actions', count: 0 },
                    ]).map(tab => (
                      <button
                        key={tab.id}
                        onClick={() => setOrdersTab(tab.id)}
                        className={`min-h-ds-touch px-4 py-2 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
                          ordersTab === tab.id
                            ? 'border-ds-accent text-ds-accent-text'
                            : 'border-transparent text-ds-text-muted hover:text-ds-text'
                        }`}
                      >
                        {tab.label}
                        {tab.count > 0 && (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-ds-accent-soft text-ds-accent-text">{tab.count}</span>
                        )}
                      </button>
                    ))}
                  </div>

                  {/* Actions Tab */}
                  {ordersTab === 'actions' && (
                    <div className="max-w-md space-y-3">
                      <button
                        onClick={handleCompleteEncounter}
                        className="min-h-ds-touch w-full px-3 py-2 bg-ds-accent text-ds-on-accent rounded-lg hover:bg-ds-accent-hover transition-colors font-medium flex items-center justify-center gap-2 text-sm"
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        {selectedEncounter.is_home_visit ? 'Finish home visit' : 'Alert Nurse'}
                      </button>
                      <button
                        onClick={handleCancelEncounter}
                        className="min-h-ds-touch w-full px-3 py-2 text-ds-critical-text border border-ds-critical-border rounded-lg hover:bg-ds-critical-soft transition-colors font-medium flex items-center justify-center gap-2 text-sm"
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                        Cancel Encounter
                      </button>
                      <p className="text-xs text-ds-text-muted text-center">No-show or patient left before being seen</p>
                    </div>
                  )}

                  {/* Lab Orders Tab */}
                  {ordersTab === 'lab' && (
                    <>
                      <h3 className="text-[11px] font-semibold text-ds-text-muted mb-3 flex items-center gap-2 uppercase tracking-wider">
                        <span className="w-6 h-6 rounded-lg bg-ds-accent-soft text-ds-accent-text flex items-center justify-center">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
                          </svg>
                        </span>
                        Lab Tests
                        {pendingLabOrders.length > 0 && (
                          <span className="ml-auto px-2 py-0.5 bg-ds-accent-soft text-ds-accent-text rounded-full text-xs font-bold">
                            {pendingLabOrders.length}
                          </span>
                        )}
                      </h3>

                      <LabTestSetChips
                        pendingLabOrders={pendingLabOrders}
                        onApplySet={handleApplyLabTestSet}
                      />

                      <div className="space-y-3">
                        <LabTestCatalogInput
                          value={currentLabOrder.test_name}
                          onChange={(value) => setCurrentLabOrder(prev => ({...prev, test_name: value, test_code: ''}))}
                          onSelect={(t) => setCurrentLabOrder(prev => ({...prev, test_name: t.test_name, test_code: t.test_code}))}
                          className="w-full px-3 py-2 border border-ds-border-control rounded-lg focus:ring-2 focus:ring-ds-focus-ring focus:border-transparent bg-ds-surface text-sm"
                          placeholder="Test name"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <PrioritySelect
                            value={currentLabOrder.priority}
                            onChange={(val) => setCurrentLabOrder({...currentLabOrder, priority: val})}
                            showScheduled={false}
                          />
                          <FrequencySelect
                            value={currentLabOrder.frequency}
                            onChange={(val) => setCurrentLabOrder({...currentLabOrder, frequency: val})}
                          />
                        </div>
                        {currentLabOrder.frequency === 'custom' && (
                          <input
                            type="text"
                            value={currentLabOrder.customFrequency || ''}
                            onChange={(e) => setCurrentLabOrder({...currentLabOrder, customFrequency: e.target.value})}
                            placeholder="e.g., Every 3 days, Twice weekly, Before meals"
                            className="w-full px-3 py-2 border border-ds-border-control rounded-lg bg-ds-surface text-sm focus:ring-2 focus:ring-ds-focus-ring"
                          />
                        )}
                        {currentLabOrder.frequency !== 'once' && currentLabOrder.frequency !== 'custom' && (
                          <div className="flex items-center gap-2">
                            <label className="text-xs text-ds-text-muted whitespace-nowrap">Occurrences:</label>
                            <input
                              type="number"
                              min={2}
                              max={30}
                              value={currentLabOrder.occurrences}
                              onChange={(e) => setCurrentLabOrder({...currentLabOrder, occurrences: parseInt(e.target.value) || 2})}
                              className="w-20 px-2 py-1.5 border border-ds-border-control rounded-lg text-sm focus:ring-2 focus:ring-ds-focus-ring"
                            />
                            <span className="text-xs text-ds-text-muted">
                              {currentLabOrder.frequency === 'daily' ? 'days' :
                               currentLabOrder.frequency === 'weekly' ? 'weeks' : 'times'}
                            </span>
                          </div>
                        )}
                        <textarea
                          value={currentLabOrder.notes}
                          onChange={(e) => setCurrentLabOrder({...currentLabOrder, notes: e.target.value})}
                          placeholder="Notes for lab (optional) — e.g. fasting sample, specific tube, special handling"
                          rows={2}
                          className="w-full px-3 py-2 border border-ds-border-control rounded-lg focus:ring-2 focus:ring-ds-focus-ring focus:border-transparent bg-ds-surface text-sm resize-none"
                        />
                        <button
                          onClick={handleAddLabOrder}
                          className="min-h-ds-touch w-full px-3 py-2 bg-ds-accent text-ds-on-accent rounded-lg hover:bg-ds-accent-hover transition-colors font-medium flex items-center justify-center gap-2 text-sm mt-auto"
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                          </svg>
                          Add Lab Order
                        </button>

                        {/* Pending Lab Orders */}
                        {pendingLabOrders.length > 0 && (
                          <div className="mt-4 space-y-2">
                            {pendingLabOrders.map((order, index) => (
                              <div key={index} className="bg-ds-subtle p-3 rounded-lg border border-ds-border flex justify-between items-start">
                                <div className="flex-1 min-w-0">
                                  <div className="font-medium text-ds-text text-sm truncate">{order.test_name}</div>
                                  <div className="text-[10px] font-bold uppercase tracking-wide text-ds-accent-text mt-0.5">{order.priority}</div>
                                </div>
                                <button
                                  onClick={() => handleEditLabOrder(index)}
                                  className="text-ds-text-muted hover:text-ds-accent-text ml-2 transition-colors"
                                  title="Edit"
                                >
                                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                  </svg>
                                </button>
                                <button
                                  onClick={() => handleRemoveLabOrder(index)}
                                  className="text-ds-text-muted hover:text-ds-critical-text ml-1 transition-colors"
                                  title="Remove"
                                >
                                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                  </svg>
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  {/* Imaging Orders Tab */}
                  {ordersTab === 'imaging' && (
                    <>
                      <h3 className="text-[11px] font-semibold text-ds-text-muted mb-3 flex items-center gap-2 uppercase tracking-wider">
                        <span className="w-6 h-6 rounded-lg bg-ds-accent-soft text-ds-accent-text flex items-center justify-center">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" />
                          </svg>
                        </span>
                        Imaging
                        {pendingImagingOrders.length > 0 && (
                          <span className="ml-auto px-2 py-0.5 bg-ds-accent-soft text-ds-brand-plum rounded-full text-xs font-bold">
                            {pendingImagingOrders.length}
                          </span>
                        )}
                      </h3>

                      <div className="space-y-3">
                        <AutocompleteInput
                          value={currentImagingOrder.imaging_type}
                          onChange={(value) => setCurrentImagingOrder({...currentImagingOrder, imaging_type: value})}
                          sectionId="imaging_types"
                          className="w-full px-3 py-2 border border-ds-border-control rounded-lg focus:ring-2 focus:ring-ds-focus-ring focus:border-transparent bg-ds-surface text-sm"
                          placeholder="Imaging type"
                        />
                        <AutocompleteInput
                          value={currentImagingOrder.body_part}
                          onChange={(value) => setCurrentImagingOrder({...currentImagingOrder, body_part: value})}
                          sectionId="imaging_body_parts"
                          className="w-full px-3 py-2 border border-ds-border-control rounded-lg focus:ring-2 focus:ring-ds-focus-ring focus:border-transparent bg-ds-surface text-sm"
                          placeholder="Body part (optional)"
                        />
                        <PrioritySelect
                          value={currentImagingOrder.priority}
                          onChange={(val) => setCurrentImagingOrder({...currentImagingOrder, priority: val})}
                        />
                        <textarea
                          value={currentImagingOrder.notes}
                          onChange={(e) => setCurrentImagingOrder({...currentImagingOrder, notes: e.target.value})}
                          placeholder="Notes for imaging (optional) — e.g. with contrast, prior surgery, motion-restricted patient"
                          rows={2}
                          className="w-full px-3 py-2 border border-ds-border-control rounded-lg focus:ring-2 focus:ring-ds-focus-ring focus:border-transparent bg-ds-surface text-sm resize-none"
                        />
                        <button
                          onClick={handleAddImagingOrder}
                          className="min-h-ds-touch w-full px-3 py-2 bg-ds-accent text-ds-on-accent rounded-lg hover:bg-ds-accent-hover transition-colors font-medium flex items-center justify-center gap-2 text-sm mt-auto"
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                          </svg>
                          Add Imaging Order
                        </button>

                        {/* Pending Imaging Orders */}
                        {pendingImagingOrders.length > 0 && (
                          <div className="mt-4 space-y-2">
                            {pendingImagingOrders.map((order, index) => (
                              <div key={index} className="bg-ds-subtle p-3 rounded-lg border border-ds-border flex justify-between items-start">
                                <div className="flex-1 min-w-0">
                                  <div className="font-medium text-ds-text text-sm truncate">{order.imaging_type}</div>
                                  {order.body_part && <div className="text-xs text-ds-text-secondary mt-0.5">{order.body_part}</div>}
                                  <div className="text-[10px] font-bold uppercase tracking-wide text-ds-accent-text mt-0.5">{order.priority}</div>
                                </div>
                                <button
                                  onClick={() => handleEditImagingOrder(index)}
                                  className="text-ds-text-muted hover:text-ds-brand-plum ml-2 transition-colors"
                                  title="Edit"
                                >
                                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                  </svg>
                                </button>
                                <button
                                  onClick={() => handleRemoveImagingOrder(index)}
                                  className="text-ds-text-muted hover:text-ds-critical-text ml-1 transition-colors"
                                  title="Remove"
                                >
                                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                  </svg>
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  {/* Pharmacy Orders Tab */}
                  {ordersTab === 'pharmacy' && (
                    <>
                      <h3 className="text-[11px] font-semibold text-ds-text-muted mb-3 flex items-center gap-2 uppercase tracking-wider">
                        <span className="w-6 h-6 rounded-lg bg-ds-success-soft text-ds-success-text flex items-center justify-center">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                          </svg>
                        </span>
                        Pharmacy
                        {pendingPharmacyOrders.length > 0 && (
                          <span className="ml-auto px-2 py-0.5 bg-ds-success-soft text-ds-success-text rounded-full text-xs font-bold">
                            {pendingPharmacyOrders.length}
                          </span>
                        )}
                      </h3>

                      <div className="space-y-3">
                        {/* Medication search with live inventory lookup */}
                        <div ref={medContainerRef} className="relative">
                          <input
                            type="text"
                            value={currentPharmacyOrder.medication_name}
                            onChange={(e) => searchMedications(e.target.value)}
                            className="w-full px-3 py-2 border border-ds-border-control rounded-lg focus:ring-2 focus:ring-ds-success focus:border-transparent bg-ds-surface text-sm"
                            placeholder="Search medication from inventory..."
                            autoComplete="off"
                          />
                          {showMedSuggestions && medSearchResults.length > 0 && (
                            <div className="absolute z-50 w-full mt-1 bg-ds-surface border border-ds-border rounded-lg shadow-ds-card max-h-60 overflow-y-auto">
                              {medSearchResults.map((med) => (
                                <button
                                  key={med.id}
                                  type="button"
                                  onClick={() => selectMedication(med)}
                                  className="min-h-ds-touch w-full px-3 py-2 text-left hover:bg-ds-success-soft border-b border-ds-border last:border-0"
                                >
                                  <div className="flex justify-between items-center">
                                    <div>
                                      <span className="font-medium text-ds-text">{med.medication_name}</span>
                                      {med.generic_name && med.generic_name !== med.medication_name && (
                                        <span className="text-xs text-ds-text-muted ml-2">({med.generic_name})</span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-3 text-xs">
                                      <span className={`font-semibold ${med.quantity_on_hand > 0 ? 'text-ds-success-text' : 'text-ds-critical-text'}`}>
                                        {med.quantity_on_hand > 0 ? `${med.quantity_on_hand} in stock` : 'Out of stock'}
                                      </span>
                                      <span className="text-ds-text-muted">GHS {Number(med.selling_price).toFixed(2)}</span>
                                    </div>
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}
                          {currentPharmacyOrder.inventory_id && (
                            <div className="flex items-center gap-3 mt-1 text-xs">
                              <span className="text-ds-success-text font-medium">
                                In stock: {currentPharmacyOrder.quantity_on_hand}
                              </span>
                              <span className="text-ds-text-muted">
                                Unit price: GHS {Number(currentPharmacyOrder.selling_price || 0).toFixed(2)}
                              </span>
                            </div>
                          )}
                          {/* Not a dead end: a doctor may prescribe something the
                              pharmacy stocks under a different name (or off-formulary).
                              Make clear the free-text is accepted and pharmacy will
                              match/substitute. */}
                          {medSearchNoMatch && !currentPharmacyOrder.inventory_id && (
                            <p className="mt-1 text-xs text-ds-warning-text">
                              Not found in inventory — you can still prescribe this; pharmacy will match or substitute it.
                            </p>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={currentPharmacyOrder.dosage}
                            onChange={(e) => setCurrentPharmacyOrder({...currentPharmacyOrder, dosage: e.target.value})}
                            className="w-full px-3 py-2 border border-ds-border-control rounded-lg focus:ring-2 focus:ring-ds-success focus:border-transparent bg-ds-surface text-sm"
                            placeholder="Dosage"
                          />
                          <AppSelect
                            value={currentPharmacyOrder.frequency}
                            onChange={(val) => setCurrentPharmacyOrder({...currentPharmacyOrder, frequency: val})}
                            options={FREQUENCY_OPTIONS.map((opt) => ({ value: opt.value, label: opt.label }))}
                            placeholder="Frequency…"
                          />
                          <input
                            type="number"
                            min="1"
                            value={currentPharmacyOrder.days_supply}
                            onChange={(e) => setCurrentPharmacyOrder({...currentPharmacyOrder, days_supply: e.target.value})}
                            className="w-full px-3 py-2 border border-ds-border-control rounded-lg focus:ring-2 focus:ring-ds-success focus:border-transparent bg-ds-surface text-sm"
                            placeholder="Days Supply"
                          />
                          <input
                            type="text"
                            value={currentPharmacyOrder.quantity}
                            onChange={(e) => setCurrentPharmacyOrder({...currentPharmacyOrder, quantity: e.target.value})}
                            className="w-full px-3 py-2 border border-ds-border-control rounded-lg focus:ring-2 focus:ring-ds-success focus:border-transparent bg-ds-surface text-sm"
                            placeholder="Qty (auto-calculated)"
                            title="Auto-calculated from frequency × days. You can override."
                          />
                          <AutocompleteInput
                            value={currentPharmacyOrder.route}
                            onChange={(value) => setCurrentPharmacyOrder({...currentPharmacyOrder, route: value})}
                            sectionId="pharmacy_routes"
                            className="w-full px-3 py-2 border border-ds-border-control rounded-lg focus:ring-2 focus:ring-ds-success focus:border-transparent bg-ds-surface text-sm"
                            placeholder="Route"
                          />
                          <input
                            type="number"
                            min="0"
                            value={currentPharmacyOrder.refills}
                            onChange={(e) => setCurrentPharmacyOrder({...currentPharmacyOrder, refills: e.target.value})}
                            className="w-full px-3 py-2 border border-ds-border-control rounded-lg focus:ring-2 focus:ring-ds-success focus:border-transparent bg-ds-surface text-sm"
                            placeholder="Refill"
                          />
                        </div>
                        {/* One-time vs Long-term. Long-term = chronic/refillable →
                            surfaces on the pharmacy refills calendar so the patient
                            gets a refill reminder. One-time = a single course. */}
                        <div>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setCurrentPharmacyOrder({...currentPharmacyOrder, is_long_term: false})}
                              className={`min-h-ds-touch px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${!currentPharmacyOrder.is_long_term ? 'bg-ds-accent text-ds-on-accent border-ds-accent' : 'bg-ds-surface text-ds-text-secondary border-ds-border-control hover:bg-ds-subtle'}`}
                              aria-pressed={!currentPharmacyOrder.is_long_term}
                            >
                              One-time
                            </button>
                            <button
                              type="button"
                              onClick={() => setCurrentPharmacyOrder({...currentPharmacyOrder, is_long_term: true})}
                              className={`min-h-ds-touch px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${currentPharmacyOrder.is_long_term ? 'bg-ds-accent text-ds-on-accent border-ds-accent' : 'bg-ds-surface text-ds-text-secondary border-ds-border-control hover:bg-ds-subtle'}`}
                              aria-pressed={currentPharmacyOrder.is_long_term}
                            >
                              Long-term (refillable)
                            </button>
                          </div>
                          <p className="mt-1 text-xs text-ds-text-muted">
                            {currentPharmacyOrder.is_long_term
                              ? 'Chronic medication — will appear on the pharmacy refills calendar for reminders.'
                              : 'Single course — no automatic refill reminder.'}
                          </p>
                        </div>
                        <AppSelect
                          value={currentPharmacyOrder.priority}
                          onChange={(val) => setCurrentPharmacyOrder({...currentPharmacyOrder, priority: val})}
                          options={[
                            { value: 'routine', label: 'Routine' },
                            { value: 'urgent', label: 'Urgent' },
                            { value: 'stat', label: 'STAT' },
                          ]}
                        />
                        <textarea
                          value={currentPharmacyOrder.notes}
                          onChange={(e) => setCurrentPharmacyOrder({...currentPharmacyOrder, notes: e.target.value})}
                          placeholder="Notes for pharmacy (optional) — e.g. take with food, may cause drowsiness, check renal function"
                          rows={2}
                          className="w-full px-3 py-2 border border-ds-border-control rounded-lg focus:ring-2 focus:ring-ds-success focus:border-transparent bg-ds-surface text-sm resize-none"
                        />
                        <button
                          onClick={handleAddPharmacyOrder}
                          disabled={checkingInteractions}
                          className="min-h-ds-touch w-full px-3 py-2 bg-ds-accent text-ds-on-accent rounded-lg hover:bg-ds-accent-hover transition-colors font-medium flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed text-sm mt-auto"
                        >
                          {checkingInteractions ? (
                            <>
                              <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                              </svg>
                              Checking Interactions...
                            </>
                          ) : (
                            <>
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                              </svg>
                              Add Pharmacy Order
                            </>
                          )}
                        </button>

                        {/* Pending Pharmacy Orders */}
                        {pendingPharmacyOrders.length > 0 && (
                          <div className="mt-4 space-y-2">
                            {pendingPharmacyOrders.map((order, index) => (
                              <div key={index} className="bg-ds-subtle p-3 rounded-lg border border-ds-border flex justify-between items-start">
                                <div className="flex-1 min-w-0">
                                  <div className="font-medium text-ds-text text-sm truncate">{order.medication_name}</div>
                                  <div className="text-xs text-ds-text-secondary mt-0.5">
                                    {order.dosage} {order.frequency && `• ${order.frequency}`}
                                  </div>
                                  {order.route && <div className="text-xs text-ds-text-secondary">{order.route} • Qty: {order.quantity}</div>}
                                  <div className="text-xs text-ds-text-secondary">
                                    {parseInt(order.refills) > 0 && <span className="text-ds-accent-text">{order.refills} refill(s)</span>}
                                    {order.days_supply && <span className="ml-2">• {order.days_supply} days supply</span>}
                                  </div>
                                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                                    <span className={`text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded ${order.is_long_term ? 'bg-ds-accent-soft text-ds-accent-text' : 'bg-ds-subtle text-ds-text-secondary'}`}>
                                      {order.is_long_term ? 'Long-term' : 'One-time'}
                                    </span>
                                    <span className="text-[10px] font-bold uppercase tracking-wide text-ds-success-text">{order.priority}</span>
                                    {order.selling_price && (
                                      <span className="text-xs text-ds-text-muted">GHS {Number(order.selling_price).toFixed(2)}/unit</span>
                                    )}
                                    {!order.inventory_id && (
                                      <span className="text-xs text-ds-warning-text font-medium">Not linked to inventory</span>
                                    )}
                                  </div>
                                </div>
                                <div className="flex flex-col gap-1 ml-2">
                                  <button
                                    onClick={() => handleEditPharmacyOrder(index)}
                                    className="text-ds-text-muted hover:text-ds-success-text transition-colors"
                                    title="Edit"
                                  >
                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                    </svg>
                                  </button>
                                  <button
                                    onClick={() => handleRemovePharmacyOrder(index)}
                                    className="text-ds-text-muted hover:text-ds-critical-text transition-colors"
                                    title="Remove"
                                  >
                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                    </svg>
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  {/* Submit All Orders Button */}
                  {(pendingLabOrders.length + pendingImagingOrders.length + pendingPharmacyOrders.length) > 0 && (
                    <div className="mt-6 pt-6 border-t border-ds-border">
                      <button
                        onClick={handleSubmitAllOrders}
                        disabled={submittingOrders}
                        className="w-full px-6 py-3 bg-ds-accent text-ds-on-accent rounded-lg hover:bg-ds-accent-hover transition-colors font-semibold text-base flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        {submittingOrders ? 'Submitting…' : `Submit All ${pendingLabOrders.length + pendingImagingOrders.length + pendingPharmacyOrders.length} Order(s)`}
                      </button>
                    </div>
                  )}
                </div>

                {/* Lab & Imaging Results Section */}
                <div className="border-t border-ds-border pt-6 mt-4">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg font-bold text-ds-text flex items-center gap-2">
                      <svg className="w-5 h-5 text-ds-accent-text" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      Lab, Imaging & Pharmacy
                    </h3>
                    <button
                      onClick={() => selectedEncounter && loadEncounterOrders(selectedEncounter.id)}
                      className="min-h-ds-touch px-3 py-1.5 text-sm bg-ds-subtle hover:bg-ds-border rounded-lg transition-colors flex items-center gap-1"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                      </svg>
                      Refresh
                    </button>
                  </div>

                  {/* Tabs */}
                  <div className="border-b border-ds-border mb-6">
                    <nav className="flex gap-2" aria-label="Results Tabs">
                      <button
                        onClick={() => setResultsTab('lab')}
                        className={`px-6 py-3 font-semibold text-sm transition-all border-b-2 ${
                          resultsTab === 'lab'
                            ? 'border-ds-brand-plum text-ds-accent-text bg-ds-accent-soft'
                            : 'border-transparent text-ds-text-secondary hover:text-ds-text hover:border-ds-border-control'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
                          </svg>
                          Lab Results
                          {encounterLabOrders.length > 0 && (
                            <span className="bg-ds-accent text-ds-on-accent text-xs px-2 py-0.5 rounded-full">
                              {encounterLabOrders.length}
                            </span>
                          )}
                        </div>
                      </button>
                      <button
                        onClick={() => setResultsTab('imaging')}
                        className={`px-6 py-3 font-semibold text-sm transition-all border-b-2 ${
                          resultsTab === 'imaging'
                            ? 'border-ds-brand-plum text-ds-accent-text bg-ds-accent-soft'
                            : 'border-transparent text-ds-text-secondary hover:text-ds-text hover:border-ds-border-control'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" />
                          </svg>
                          Imaging Results
                          {encounterImagingOrders.length > 0 && (
                            <span className="bg-ds-accent text-ds-on-accent text-xs px-2 py-0.5 rounded-full">
                              {encounterImagingOrders.length}
                            </span>
                          )}
                        </div>
                      </button>
                      <button
                        onClick={() => setResultsTab('pharmacy')}
                        className={`px-6 py-3 font-semibold text-sm transition-all border-b-2 ${
                          resultsTab === 'pharmacy'
                            ? 'border-ds-success text-ds-success-text bg-ds-success-soft'
                            : 'border-transparent text-ds-text-secondary hover:text-ds-text hover:border-ds-border-control'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                          </svg>
                          Pharmacy
                          {encounterPharmacyOrders.length > 0 && (
                            <span className="bg-ds-success text-white dark:text-ds-canvas text-xs px-2 py-0.5 rounded-full">
                              {encounterPharmacyOrders.length}
                            </span>
                          )}
                        </div>
                      </button>
                    </nav>
                  </div>

                  {/* Lab Results Tab */}
                  {resultsTab === 'lab' && (
                    <div>
                      {encounterLabOrders.length === 0 ? (
                        <div className="text-center py-12 text-ds-text-muted">
                          <svg className="w-16 h-16 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
                          </svg>
                          <p className="text-lg font-medium">No lab orders for this encounter</p>
                          <p className="text-sm mt-1">Lab orders and results will appear here</p>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {encounterLabOrders.map((order) => (
                            <div
                              key={order.id}
                              className={`p-4 rounded-ds-card border-2 ${
                                order.status === 'completed'
                                  ? 'border-ds-success/30 bg-ds-success-soft'
                                  : order.status === 'in_progress'
                                  ? 'border-ds-warning-border bg-ds-warning-soft'
                                  : 'border-ds-border bg-ds-subtle'
                              }`}
                            >
                              <div className="flex justify-between items-start">
                                <div className="flex-1">
                                  <div className="flex items-center gap-3">
                                    <h4 className="font-bold text-ds-text text-lg">{order.test_name}</h4>
                                    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                                      order.status === 'completed'
                                        ? 'bg-ds-success-soft text-ds-success-text'
                                        : order.status === 'in_progress'
                                        ? 'bg-ds-warning-soft text-ds-warning-text'
                                        : 'bg-ds-border text-ds-text'
                                    }`}>
                                      {order.status === 'completed' ? 'RESULTED' : order.status === 'in_progress' ? 'IN PROGRESS' : 'PENDING'}
                                    </span>
                                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                                      order.priority === 'stat'
                                        ? 'bg-ds-critical-soft text-ds-critical-text'
                                        : order.priority === 'urgent'
                                        ? 'bg-ds-warning-soft text-ds-warning-text'
                                        : 'bg-ds-accent-soft text-ds-accent-text'
                                    }`}>
                                      {order.priority.toUpperCase()}
                                    </span>
                                  </div>
                                  <div className="text-sm text-ds-text-muted mt-1">
                                    Ordered: {new Date(order.ordered_at).toLocaleString()}
                                  </div>
                                  {order.status === 'completed' && order.results && (
                                    <div className="mt-3 p-3 bg-ds-surface rounded-lg border border-ds-success/50">
                                      <div className="text-sm font-semibold text-ds-success-text mb-2">Results</div>
                                      <LabResultsInline result={order.results} orderId={order.id} />
                                      {order.completed_at && (
                                        <div className="text-xs text-ds-text-muted mt-2">
                                          Resulted: {new Date(order.completed_at).toLocaleString()}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                                {(order.status === 'ordered' || order.status === 'pending' || order.status === 'in_progress') && (
                                  <button
                                    onClick={() => handleCancelLabOrder(order.id)}
                                    className="min-h-ds-touch ml-3 px-4 py-2 text-sm font-semibold text-ds-critical-text bg-ds-critical-soft border border-ds-critical-border rounded-lg hover:bg-ds-critical-soft transition-colors flex items-center gap-1.5 flex-shrink-0"
                                  >
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                    </svg>
                                    Cancel
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Imaging Results Tab */}
                  {resultsTab === 'imaging' && (
                    <div>
                      {encounterImagingOrders.length === 0 ? (
                        <div className="text-center py-12 text-ds-text-muted">
                          <svg className="w-16 h-16 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" />
                          </svg>
                          <p className="text-lg font-medium">No imaging orders for this encounter</p>
                          <p className="text-sm mt-1">Imaging orders and results will appear here</p>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {encounterImagingOrders.map((order) => (
                            <div
                              key={order.id}
                              className={`p-4 rounded-ds-card border-2 ${
                                order.status === 'completed'
                                  ? 'border-ds-success/30 bg-ds-success-soft'
                                  : order.status === 'in_progress'
                                  ? 'border-ds-warning-border bg-ds-warning-soft'
                                  : 'border-ds-border bg-ds-subtle'
                              }`}
                            >
                              <div className="flex justify-between items-start">
                                <div className="flex-1">
                                  <div className="flex items-center gap-3">
                                    <h4 className="font-bold text-ds-text text-lg">{order.imaging_type}</h4>
                                    {order.body_part && (
                                      <span className="text-ds-text-secondary">- {order.body_part}</span>
                                    )}
                                    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                                      order.status === 'completed'
                                        ? 'bg-ds-success-soft text-ds-success-text'
                                        : order.status === 'in_progress'
                                        ? 'bg-ds-warning-soft text-ds-warning-text'
                                        : 'bg-ds-border text-ds-text'
                                    }`}>
                                      {order.status === 'completed' ? 'RESULTED' : order.status === 'in_progress' ? 'IN PROGRESS' : 'PENDING'}
                                    </span>
                                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                                      order.priority === 'stat'
                                        ? 'bg-ds-critical-soft text-ds-critical-text'
                                        : order.priority === 'urgent'
                                        ? 'bg-ds-warning-soft text-ds-warning-text'
                                        : 'bg-ds-accent-soft text-ds-accent-text'
                                    }`}>
                                      {order.priority.toUpperCase()}
                                    </span>
                                  </div>
                                  <div className="text-sm text-ds-text-muted mt-1">
                                    Ordered: {new Date(order.ordered_at).toLocaleString()}
                                  </div>
                                  {order.status === 'completed' && order.results && (
                                    <div className="mt-3 p-3 bg-ds-surface rounded-lg border border-ds-success/50">
                                      <div className="text-sm font-semibold text-ds-success-text mb-1">Results/Findings:</div>
                                      <div className="text-ds-text whitespace-pre-wrap">{order.results}</div>
                                      {order.completed_at && (
                                        <div className="text-xs text-ds-text-muted mt-2">
                                          Resulted: {new Date(order.completed_at).toLocaleString()}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                                {(order.status === 'ordered' || order.status === 'pending') && (
                                  <button
                                    onClick={() => handleCancelImagingOrder(order.id)}
                                    className="min-h-ds-touch ml-2 px-3 py-1.5 text-xs font-semibold text-ds-critical-text bg-ds-surface border border-ds-critical-border rounded-lg hover:bg-ds-critical-soft transition-colors"
                                  >
                                    Cancel
                                  </button>
                                )}
                                {order.study_instance_uid && (
                                  <button
                                    onClick={async () => {
                                      try {
                                        await imagingAPI.openViewerForOrder(order.id);
                                      } catch (err: any) {
                                        showToast(err?.response?.data?.detail || err?.message || 'Failed to open viewer', 'error');
                                      }
                                    }}
                                    className="min-h-ds-touch ml-2 px-3 py-1.5 text-xs font-semibold text-ds-on-accent bg-ds-accent hover:bg-ds-accent-hover rounded-lg transition-colors"
                                  >
                                    View Images
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Pharmacy Tab */}
                  {resultsTab === 'pharmacy' && (
                    <div>
                      {encounterPharmacyOrders.length === 0 ? (
                        <div className="text-center py-12 text-ds-text-muted">
                          <svg className="w-16 h-16 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                          </svg>
                          <p className="text-lg font-medium">No pharmacy orders for this encounter</p>
                          <p className="text-sm mt-1">Pharmacy orders and dispensing status will appear here</p>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {encounterPharmacyOrders.map((order) => (
                            <div
                              key={order.id}
                              className={`p-4 rounded-ds-card border-2 ${
                                order.status === 'dispensed'
                                  ? 'border-ds-success/30 bg-ds-success-soft'
                                  : order.status === 'ready'
                                  ? 'border-ds-accent/30 bg-ds-accent-soft'
                                  : order.status === 'processing'
                                  ? 'border-ds-warning-border bg-ds-warning-soft'
                                  : 'border-ds-border bg-ds-subtle'
                              }`}
                            >
                              <div className="flex justify-between items-start">
                                <div className="flex-1">
                                  <div className="flex items-center gap-3 flex-wrap">
                                    <h4 className="font-bold text-ds-text text-lg">{order.medication_name}</h4>
                                    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                                      order.status === 'dispensed'
                                        ? 'bg-ds-success-soft text-ds-success-text'
                                        : order.status === 'ready'
                                        ? 'bg-ds-accent/30 text-ds-accent-text'
                                        : order.status === 'processing'
                                        ? 'bg-ds-warning-soft text-ds-warning-text'
                                        : 'bg-ds-border text-ds-text'
                                    }`}>
                                      {order.status === 'dispensed' ? 'DISPENSED' :
                                       order.status === 'ready' ? 'READY FOR PICKUP' :
                                       order.status === 'processing' ? 'PROCESSING' : 'ORDERED'}
                                    </span>
                                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                                      order.priority === 'stat'
                                        ? 'bg-ds-critical-soft text-ds-critical-text'
                                        : order.priority === 'urgent'
                                        ? 'bg-ds-warning-soft text-ds-warning-text'
                                        : 'bg-ds-accent-soft text-ds-accent-text'
                                    }`}>
                                      {order.priority.toUpperCase()}
                                    </span>
                                  </div>
                                  <div className="text-sm text-ds-text-secondary mt-2">
                                    <span className="font-medium">Dosage:</span> {order.dosage} |
                                    <span className="font-medium ml-2">Frequency:</span> {order.frequency} |
                                    <span className="font-medium ml-2">Route:</span> {order.route}
                                  </div>
                                  <div className="text-sm text-ds-text-secondary mt-1">
                                    <span className="font-medium">Quantity:</span> {order.quantity}
                                    {order.refills > 0 && (
                                      <span className="ml-3 text-ds-accent-text">
                                        <span className="font-medium">Refills:</span> {order.refills}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-sm text-ds-text-muted mt-2">
                                    Ordered: {new Date(order.ordered_date).toLocaleString()}
                                  </div>
                                  {order.status === 'dispensed' && order.dispensed_date && (
                                    <div className="mt-3 p-3 bg-ds-surface rounded-lg border border-ds-success/50">
                                      <div className="text-sm font-semibold text-ds-success-text mb-1">Dispensed</div>
                                      <div className="text-sm text-ds-text-secondary">
                                        {new Date(order.dispensed_date).toLocaleString()}
                                        {order.dispensed_by_name && (
                                          <span className="ml-2">by {order.dispensed_by_name}</span>
                                        )}
                                      </div>
                                    </div>
                                  )}
                                  {/* Cancel allowed any time before dispensing — including while
                                      pharmacy is preparing it (in_progress/ready) — e.g. a newly
                                      discovered allergy. ('approved' was a legacy status; once the
                                      pharmacy picked the order up the button used to vanish, so
                                      doctors couldn't pull an order mid-prep.) After dispensing,
                                      use the return flow instead. */}
                                  {(order.status === 'ordered' || order.status === 'in_progress' || order.status === 'ready') && (
                                    <button
                                      onClick={() => handleCancelPharmacyOrder(order.id)}
                                      className="min-h-ds-touch mt-3 px-4 py-2 text-ds-critical-text bg-ds-critical-soft border border-ds-critical-border text-sm rounded-lg hover:bg-ds-critical-soft transition-colors flex items-center gap-2"
                                    >
                                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                      </svg>
                                      Cancel Order
                                    </button>
                                  )}
                                  {/* Refill button for dispensed orders with remaining refills */}
                                  {order.status === 'dispensed' && order.refills > 0 && (
                                    <button
                                      onClick={async () => {
                                        try {
                                          await apiClient.post(`/orders/pharmacy/${order.id}/refill`);
                                          showToast('Refill order created successfully', 'success');
                                          if (selectedEncounter) {
                                            const res = await apiClient.get(`/orders/encounter/${selectedEncounter.id}`);
                                            setEncounterPharmacyOrders(res.data.pharmacy_orders || []);
                                          }
                                        } catch (error: any) {
                                          showToast(error.response?.data?.error || 'Failed to create refill', 'error');
                                        }
                                      }}
                                      className="min-h-ds-touch mt-3 px-4 py-2 bg-ds-accent text-ds-on-accent text-sm rounded-lg hover:bg-ds-accent-hover transition-colors flex items-center gap-2"
                                    >
                                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                                      </svg>
                                      Refill ({order.refills} remaining)
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
          </div>
        ) : (
          <div className="bg-ds-surface rounded-ds-card shadow-ds-card border border-ds-border p-12 mt-4">
            <div className="text-center text-ds-text-muted">
              <svg className="w-20 h-20 mx-auto mb-4 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
              <p className="text-xl font-semibold text-ds-text-muted mb-1">Select a patient to begin</p>
              <p className="text-sm text-ds-text-muted">Choose from the active patients above or wait for a nurse alert</p>
            </div>
          </div>
        )}
      </div>

      {/* Patient Quick View Side Panel */}
      {quickViewPatientId && (
        <PatientQuickView
          patientId={quickViewPatientId}
          onClose={() => setQuickViewPatientId(null)}
          showHealthStatus={true}
        />
      )}

      {/* Vital Signs History Modal */}
      {showVitalsHistory && selectedEncounter && (
        <VitalSignsHistory
          patientId={selectedEncounter.patient_id}
          onClose={() => setShowVitalsHistory(false)}
        />
      )}

      {/* Allergy Warning Modal */}
      <AllergyWarningModal
        isOpen={showAllergyWarning}
        medicationName={currentPharmacyOrder.medication_name}
        warnings={allergyWarnings}
        onConfirm={(reason) => {
          showToast(`Allergy override documented: ${reason}`, 'warning');
          setShowAllergyWarning(false);
          setAllergyWarnings([]);
          addMedicationToList(reason);
        }}
        onCancel={() => {
          setShowAllergyWarning(false);
          setAllergyWarnings([]);
        }}
      />

      {/* Drug Interaction Warning Modal */}
      {showInteractionModal && drugInteractions.length > 0 && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-ds-surface rounded-ds-card shadow-ds-overlay w-full max-w-lg mx-4">
            <div className="px-6 py-4 border-b border-ds-border bg-gradient-to-r from-ds-critical-soft to-ds-warning-soft rounded-t-xl">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-ds-critical-soft flex items-center justify-center">
                  <svg className="w-6 h-6 text-ds-critical-text" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-lg font-bold text-ds-critical-text">Drug Interaction Warning</h3>
                  <p className="text-sm text-ds-critical-text">Potential interaction detected for {currentPharmacyOrder.medication_name}</p>
                </div>
              </div>
            </div>
            <div className="p-6 max-h-96 overflow-y-auto">
              <div className="space-y-4">
                {drugInteractions.map((interaction, index) => (
                  <div
                    key={index}
                    className={`p-4 rounded-lg border-l-4 ${
                      interaction.severity === 'severe' || interaction.severity === 'contraindicated'
                        ? 'bg-ds-critical-soft border-ds-critical'
                        : interaction.severity === 'moderate'
                          ? 'bg-ds-warning-soft border-ds-warning'
                          : 'bg-ds-subtle border-ds-border-control'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <span className={`px-2 py-1 text-xs font-bold rounded uppercase ${
                        interaction.severity === 'severe' || interaction.severity === 'contraindicated'
                          ? 'bg-ds-critical text-white'
                          : interaction.severity === 'moderate'
                            ? 'bg-ds-warning text-white dark:text-ds-canvas'
                            : 'bg-ds-text-secondary text-ds-canvas'
                      }`}>
                        {interaction.severity}
                      </span>
                      <span className="text-sm font-semibold text-ds-text">
                        {interaction.drug1} + {interaction.drug2}
                      </span>
                    </div>
                    <p className="text-sm text-ds-text-secondary mb-2">{interaction.description}</p>
                    {interaction.recommendation && (
                      <p className="text-sm text-ds-text-secondary bg-ds-surface p-2 rounded">
                        <span className="font-semibold">Recommendation:</span> {interaction.recommendation}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <div className="px-6 py-4 border-t border-ds-border bg-ds-subtle rounded-b-ds-card flex gap-3 justify-end">
              <button
                onClick={() => {
                  setShowInteractionModal(false);
                  setDrugInteractions([]);
                }}
                className="min-h-ds-touch px-4 py-2 text-ds-text-secondary font-semibold hover:bg-ds-border rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmMedicationWithInteraction}
                className="min-h-ds-touch px-4 py-2 bg-ds-warning text-white dark:text-ds-canvas font-semibold rounded-lg hover:bg-ds-warning/90 transition-colors"
              >
                Add Anyway (Document Warning)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Claim Review Modal */}
      {showClaimReviewModal && selectedReviewClaim && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-ds-surface rounded-ds-card shadow-ds-overlay w-full max-w-2xl mx-4 max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-ds-border bg-gradient-to-r from-ds-warning-soft to-ds-warning-soft">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold text-ds-text">Review Claim {selectedReviewClaim.claim_number}</h3>
                  <p className="text-sm text-ds-text-secondary">Insurance claim requires physician review</p>
                </div>
                <button onClick={() => setShowClaimReviewModal(false)} className="text-ds-text-muted hover:text-ds-text-secondary">
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
            <div className="p-6 space-y-4">
              {/* Patient Info */}
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-ds-subtle rounded-lg p-3">
                  <p className="text-xs text-ds-text-muted">Patient</p>
                  <p className="font-semibold text-ds-text">{selectedReviewClaim.patient_name}</p>
                  <p className="text-sm text-ds-text-secondary">{selectedReviewClaim.patient_number}</p>
                </div>
                <div className="bg-ds-subtle rounded-lg p-3">
                  <p className="text-xs text-ds-text-muted">Insurance</p>
                  <p className="font-semibold text-ds-text">{selectedReviewClaim.insurance_provider_name}</p>
                  <p className="text-sm text-ds-text-secondary">Member: {selectedReviewClaim.member_id || 'N/A'}</p>
                </div>
              </div>

              {/* Diagnosis */}
              <div className="bg-ds-info-soft rounded-lg p-3 border border-ds-info/30">
                <p className="text-xs text-ds-info-text font-medium">Primary Diagnosis</p>
                <p className="font-semibold text-ds-text">
                  {selectedReviewClaim.primary_diagnosis_code} - {selectedReviewClaim.primary_diagnosis_desc || 'No description'}
                </p>
              </div>

              {/* Claim Amount */}
              <div className="bg-ds-success-soft rounded-lg p-3 border border-ds-success/30">
                <p className="text-xs text-ds-success-text font-medium">Claim Amount</p>
                <p className="text-2xl font-bold text-ds-success-text">GHS {parseFloat(selectedReviewClaim.total_charged || 0).toFixed(2)}</p>
              </div>

              {/* Validation Issues */}
              {selectedReviewClaim.validation_issues && selectedReviewClaim.validation_issues.length > 0 && (
                <div className="bg-ds-critical-soft rounded-lg p-3 border border-ds-critical-border">
                  <p className="text-xs text-ds-critical-text font-medium mb-2">Validation Issues</p>
                  {selectedReviewClaim.validation_issues.map((issue: any, idx: number) => (
                    <p key={idx} className="text-sm text-ds-critical-text">{issue.issue}</p>
                  ))}
                  {selectedReviewClaim.validation_override_reason && (
                    <p className="text-sm text-ds-text-secondary mt-2 p-2 bg-ds-surface rounded">
                      <span className="font-medium">Override reason:</span> {selectedReviewClaim.validation_override_reason}
                    </p>
                  )}
                </div>
              )}

              {/* Review Notes */}
              <div>
                <label className="block text-sm font-medium text-ds-text-secondary mb-2">Review Notes</label>
                <textarea
                  value={claimReviewNotes}
                  onChange={(e) => setClaimReviewNotes(e.target.value)}
                  placeholder="Enter your review notes (required for rejection)..."
                  rows={3}
                  className="w-full px-3 py-2 border border-ds-border-control rounded-lg focus:ring-2 focus:ring-ds-warning focus:border-ds-warning"
                />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-ds-border bg-ds-subtle flex gap-3 justify-end">
              <button
                onClick={() => setShowClaimReviewModal(false)}
                className="min-h-ds-touch px-4 py-2 text-ds-text-secondary font-semibold hover:bg-ds-border rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleRejectClaim}
                className="min-h-ds-touch px-4 py-2 bg-ds-critical text-white font-semibold rounded-lg hover:bg-ds-critical/90 transition-colors"
              >
                Reject Claim
              </button>
              <button
                onClick={handleApproveClaim}
                className="min-h-ds-touch px-4 py-2 bg-ds-success text-white dark:text-ds-canvas font-semibold rounded-lg hover:bg-ds-success/90 transition-colors"
              >
                Approve Claim
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Complete Encounter / Follow-Up Modal */}
      {showFollowUpModal && selectedEncounter && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-ds-surface rounded-ds-card shadow-ds-overlay w-full max-w-md mx-4">
            <div className="px-6 py-4 border-b border-ds-border bg-gradient-to-r from-ds-accent-soft to-ds-accent-soft rounded-t-xl">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-ds-accent-soft flex items-center justify-center">
                  <svg className="w-6 h-6 text-ds-accent-text" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-lg font-bold text-ds-text">{selectedEncounter.is_home_visit ? 'Finish home visit' : 'Complete Encounter'}</h3>
                  <p className="text-sm text-ds-text-secondary">{selectedEncounter.patient_name}</p>
                </div>
              </div>
            </div>
            <div className="p-6 space-y-4">
              {/* Say it up front rather than letting them fill in the follow-up
                  details and then be rejected on submit. */}
              {encounterDiagnoses.length === 0 && (
                <div className="p-3 bg-ds-critical-soft border border-ds-critical-border rounded-lg">
                  <p className="text-sm font-semibold text-ds-critical-text">A diagnosis is required</p>
                  <p className="text-sm text-ds-critical-text mt-1">
                    This visit can't be closed until a diagnosis is recorded. Close this box, add one under
                    Diagnoses, then complete the encounter.
                  </p>
                </div>
              )}
              <p className="text-ds-text-secondary">
                The patient will be sent back to the nurse for follow-up care.
              </p>

              <p className="text-xs text-ds-text-muted">A standard follow-up call will be scheduled automatically on the next Monday or Thursday. Use the options below for additional scheduling.</p>

              {/* Follow-up visit checkbox */}
              <label className="flex items-center gap-3 p-3 bg-ds-subtle rounded-lg cursor-pointer hover:bg-ds-subtle transition-colors">
                <input
                  type="checkbox"
                  checked={followUpRequired}
                  onChange={(e) => setFollowUpRequired(e.target.checked)}
                  className="w-5 h-5 text-ds-accent-text border-ds-border-control rounded focus:ring-ds-focus-ring"
                />
                <span className="font-medium text-ds-text-secondary">Schedule follow-up visit</span>
              </label>

              {followUpRequired && (
                <div className="space-y-4 pl-2 border-l-4 border-ds-accent/30 ml-2">
                  <div>
                    <AppSelect
                      label="Timeframe"
                      value={followUpTimeframe}
                      onChange={(val) => setFollowUpTimeframe(val)}
                      options={[
                        { value: '48-72 hours', label: '48-72 hours (post-op / acute)' },
                        { value: '1 week', label: '1 week' },
                        { value: '2 weeks', label: '2 weeks' },
                        { value: '3 weeks', label: '3 weeks' },
                        { value: '1 month', label: '1 month' },
                        { value: '2 months', label: '2 months' },
                        { value: '3 months', label: '3 months' },
                        { value: '6 months', label: '6 months' },
                      ]}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-ds-text-secondary mb-1">Reason</label>
                    <input
                      type="text"
                      value={followUpReason}
                      onChange={(e) => setFollowUpReason(e.target.value)}
                      placeholder="e.g., Review lab results, Check wound healing"
                      className="w-full px-3 py-2 border border-ds-border-control rounded-lg focus:ring-2 focus:ring-ds-focus-ring focus:border-ds-accent"
                    />
                  </div>
                </div>
              )}

              {/* Shown on the patient's portal visit summary */}
              <div>
                <label htmlFor="patient-note" className="block text-sm font-medium text-ds-text-secondary mb-1">
                  Notes for the patient <span className="font-normal text-ds-text-muted">(optional)</span>
                </label>
                <textarea
                  id="patient-note"
                  value={patientNote}
                  onChange={(e) => setPatientNote(e.target.value)}
                  maxLength={2000}
                  rows={3}
                  placeholder="e.g., Drink plenty of water, rest for 2 days, come back if the fever lasts more than 3 days."
                  className="w-full px-3 py-2 border border-ds-border-control rounded-lg focus:ring-2 focus:ring-ds-focus-ring focus:border-ds-accent"
                />
                <p className="text-xs text-ds-text-muted mt-1">
                  The patient sees this in their portal visit summary, with the diagnosis, medicines, tests and follow-up (including its reason). Your assessment and plan stay private.
                </p>
              </div>

              {/* Review call checkbox */}
              <label className="flex items-center gap-3 p-3 bg-ds-warning-soft rounded-lg cursor-pointer hover:bg-ds-warning-soft transition-colors border border-ds-warning-border">
                <input
                  type="checkbox"
                  checked={reviewRequired}
                  onChange={(e) => setReviewRequired(e.target.checked)}
                  className="w-5 h-5 text-ds-warning-text border-ds-border-control rounded focus:ring-ds-warning"
                />
                <div>
                  <span className="font-medium text-ds-warning-text">Schedule follow-up call</span>
                  <p className="text-xs text-ds-warning-text">Nurse will call the patient on the specified date instead of the standard auto-scheduled follow-up</p>
                </div>
              </label>

              {reviewRequired && (
                <div className="space-y-4 pl-2 border-l-4 border-ds-warning-border ml-2">
                  <div>
                    <label className="block text-sm font-medium text-ds-text-secondary mb-1">Call Date *</label>
                    <input
                      type="date"
                      value={reviewDate}
                      onChange={(e) => setReviewDate(e.target.value)}
                      min={new Date().toISOString().split('T')[0]}
                      className="w-full px-3 py-2 border border-ds-border-control rounded-lg focus:ring-2 focus:ring-ds-warning focus:border-ds-warning"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-ds-text-secondary mb-1">Reason for review *</label>
                    <input
                      type="text"
                      value={reviewReason}
                      onChange={(e) => setReviewReason(e.target.value)}
                      placeholder="e.g., Check blood pressure, Verify medication compliance"
                      className="w-full px-3 py-2 border border-ds-border-control rounded-lg focus:ring-2 focus:ring-ds-warning focus:border-ds-warning"
                    />
                  </div>
                </div>
              )}
            </div>
            <div className="px-6 py-4 border-t border-ds-border bg-ds-subtle rounded-b-ds-card flex gap-3 justify-end">
              <button
                onClick={() => setShowFollowUpModal(false)}
                className="min-h-ds-touch px-4 py-2 text-ds-text-secondary font-semibold hover:bg-ds-border rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmCompleteEncounter}
                disabled={encounterDiagnoses.length === 0}
                title={encounterDiagnoses.length === 0 ? 'Record a diagnosis before completing this visit' : undefined}
                className="min-h-ds-touch px-4 py-2 bg-ds-accent text-ds-on-accent font-semibold rounded-lg hover:bg-ds-accent-hover transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-ds-accent/50"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                </svg>
                {selectedEncounter.is_home_visit ? 'Finish visit' : 'Alert Nurse'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lab Result modal — opens from the Results Alerts widget */}
      {openedLabResult && (
        <LabResultModal
          order={openedLabResult}
          onClose={() => setOpenedLabResult(null)}
          footer={
            <div className="flex gap-2">
              <button
                onClick={() => setOpenedLabResult(null)}
                className="min-h-ds-touch px-4 py-2 text-ds-text-secondary font-semibold hover:bg-ds-border rounded-lg transition-colors"
              >
                Close
              </button>
              <button
                onClick={() => handleReviewLabResult(openedLabResult.id)}
                className="min-h-ds-touch px-4 py-2 bg-ds-success text-white dark:text-ds-canvas font-semibold rounded-lg hover:bg-ds-success/90 transition-colors flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                Mark as Reviewed
              </button>
            </div>
          }
        />
      )}
    </AppLayout>
  );
};

export default DoctorDashboard;
