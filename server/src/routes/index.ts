import express from 'express';
import {
  register,
  login,
  logout,
  logoutAll,
  getCurrentUser,
  impersonateUser,
  switchToDemoRole,
  changePassword,
  requestPasswordReset,
  resetPassword,
  getLoginHistory,
  getAllLoginAttempts,
  getBreakglassAlerts,
  unlockAccount,
  forcePasswordReset,
} from '../controllers/authController';
import {
  getAllUsers,
  getUserById,
  createUser,
  updateUser,
  updateMyPhone,
  deleteUser,
  activateUser,
  getActiveDoctors,
  getActiveLabReviewers,
  resetUserPassword,
} from '../controllers/userController';
import {
  createPatient,
  getPatients,
  getPatientById,
  updatePatient,
  getPatientSummary,
  getMedicationInteractions,
  checkDuplicates,
  getAISummary,
} from '../controllers/patientController';
import { getDuplicateCandidates, mergePatients } from '../controllers/patientMergeController';
import {
  createEncounter,
  getEncounters,
  getEncounterById,
  getEncounterDetails,
  updateEncounter,
  addDiagnosis,
  deleteDiagnosis,
  updateChiefComplaint,
  setSelfPayTier,
  setBillingPayer,
} from '../controllers/encounterController';
import {
  createAppointment,
  getAppointments,
  updateAppointment,
  cancelAppointment,
  markNoShow,
  getTodayAppointments,
} from '../controllers/appointmentController';
import {
  prescribeMedication,
  getPatientMedications,
  updateMedication,
  discontinueMedication,
  checkAllergies,
} from '../controllers/medicationController';
import {
  checkInPatient,
  assignRoom,
  assignNurse,
  assignDoctor,
  nurseStartEncounter,
  addVitalSigns,
  getVitalSignsHistory,
  alertDoctor,
  updateTriagePriority,
  recordMedicationAdministration,
  getNurseNotifications,
  doctorStartEncounter,
  getEncountersByRoom,
  getAvailableRooms,
  getAvailableNurses,
  getAvailableDoctors,
  getPatientQueue,
  getNurseAssignedPatients,
  doctorCompleteEncounter,
  releaseRoom,
  releaseToNurse,
  getCompletedEncounters,
  getReceptionistAlerts,
  markAlertAsRead,
  getAlertDetails,
  rescheduleFollowUp,
  checkoutPatient,
} from '../controllers/workflowController';
import {
  createClinicalNote,
  getEncounterNotes,
  getPatientNotes,
  updateClinicalNote,
  signClinicalNote,
  getSignedNotes,
} from '../controllers/clinicalNotesController';
import {
  createLabOrder,
  getLabOrders,
  updateLabOrder,
  deferLabOrder,
  deleteLabResult,
  getLabResultAudit,
  verifyLabResult,
  rejectLabResult,
  getPendingVerificationQueue,
  createImagingOrder,
  checkImagingNameIsLab,
  getImagingOrders,
  updateImagingOrder,
  createPharmacyOrder,
  getPharmacyOrders,
  getPharmacyOrderActivity,
  updatePharmacyOrder,
  setPharmacyOrderPaymentMode,
  processRefill,
  processReturn,
  getAllEncounterOrders,
  getDoctorAlerts,
  doctorReviewLabResult,
  getDoctorDelinquent,
  getCriticalResultAlerts,
  acknowledgeCriticalResult,
  createCriticalResultAlert,
  dispenseWalkInOrder,
} from '../controllers/ordersController';
import {
  getLabTestSets,
  createLabTestSet,
  applyLabTestSet,
  deleteLabTestSet,
} from '../controllers/labTestSetsController';
import {
  getCorporateClients,
  createCorporateClient,
  updateCorporateClient,
  deleteCorporateClient,
  getInsuranceProviders,
  createInsuranceProvider,
  updateInsuranceProvider,
  deleteInsuranceProvider,
  getPatientPayerSources,
  updatePatientPayerSources,
  getStaffBenefit,
  upsertStaffBenefit,
} from '../controllers/payerSourcesController';
import {
  getAllInvoices,
  getInvoiceById,
  getInvoicesByPatient,
  getPatientStatement,
  getInvoiceByEncounter,
  createOrGetInvoice,
  updateInvoice,
  deferPayment,
  getPendingPayments,
  createSpecialInvoice,
  submitInvoiceToPayer,
  settlePayerInvoice,
  getUnbilledPayerInvoices,
} from '../controllers/invoiceController';
import {
  getAllCharges,
  addChargeToInvoice,
  getInvoiceItems,
  removeInvoiceItem,
  updateInvoiceItem,
  createCharge,
  updateCharge,
  getPayerPricesForCharge,
  upsertPayerPricesForCharge,
  getPayerSchedule,
  upsertPayerSchedule,
  getAllPayers,
} from '../controllers/chargeMasterController';
import {
  getAllReceipts,
  getReceiptById,
} from '../controllers/receiptsController';
import {
  routePatientToDepartment,
  getDepartmentQueue,
  getDepartmentWalkIns,
  updateRoutingStatus,
  getPatientRoutingHistory,
  cancelRouting,
  getPharmacyWalkIns,
} from '../controllers/departmentRoutingController';
import {
  searchPatients,
  searchEncounters,
  quickSearch,
} from '../controllers/searchController';
import {
  getPatientContacts,
  exportPatientContacts,
  listPatientContacts,
  setMarketingOptOut,
} from '../controllers/marketingController';
import { listHomeVisits, startHomeVisit, homeVisitOnMyWay } from '../controllers/homeVisitController';
import { getDoctorPatientsReport } from '../controllers/doctorPatientsReportController';
import { listDeliveries, getDelivery, createDelivery, updateDelivery, setDeliveryStatus, collectDeliveryPayment } from '../controllers/deliveryController';
import {
  importMarketingContacts,
  listMarketingContacts,
  setMarketingContactOptOut,
  listMarketingContactImports,
  removeMarketingContactImport,
} from '../controllers/marketingImportController';
import {
  getSmsStatus,
  previewSmsCampaign,
  listSmsCampaigns,
  createSmsCampaign,
  getSmsCampaign,
  approveSmsCampaign,
  rejectSmsCampaign,
  cancelSmsCampaign,
  sendSmsCampaignBatch,
  arkeselDeliveryCallback,
} from '../controllers/smsCampaignController';
import {
  getSmsCampaignReport,
  exportSmsCampaignRecipients,
  getSmsCampaignSummary,
} from '../controllers/smsCampaignReportController';
import {
  getPatientTextSettings,
  updatePatientTextSettings,
  getPatientTextLog,
  runPatientTextsNow,
  cronDailyPatientTexts,
  setReminderOptOut,
  getPortalInvitePreview,
  sendPortalInvites,
} from '../controllers/patientTextController';
import {
  getPortalLabs,
  getPortalImaging,
  getPortalMedications,
  getPortalAppointments,
  getPortalBills,
  getPortalVisits,
} from '../controllers/patientPortalRecordsController';
import {
  getMyMessages,
  sendMyMessage,
  listConversations,
  getConversation,
  replyToPatient,
} from '../controllers/portalMessagesController';
import {
  orderNurseProcedure,
  getNurseProcedures,
  startNurseProcedure,
  completeNurseProcedure,
  getAvailableNurseProcedures,
  cancelNurseProcedure,
  updateNurseProcedure,
} from '../controllers/nurseProceduresController';
import {
  getHP,
  saveHPSection,
  getHPStatus,
  signSOAP,
  getAddenda,
  addAddendum,
} from '../controllers/hpController';
import { parseDictation, transcribeAudio, polishSection } from '../controllers/smartDictationController';
import {
  explainDrugInteraction,
  verifyDosage,
  suggestSubstitutions,
  generateCounseling,
  parseVoiceCommand,
  getAIStatus,
  suggestTriagePriority,
  suggestTestOrders,
  getPatientTestSuggestions,
  generateEncounterSummary,
} from '../controllers/aiController';
import {
  getSystemUpdates,
  createSystemUpdate,
  updateSystemUpdate,
  deleteSystemUpdate,
  getUpdateStats,
} from '../controllers/systemUpdatesController';
import {
  getShortStayBeds, assignBed, releaseBed, getEncounterShortStayHistory, getShortStayHistory, getShortStay,
  updateShortStay, addShortStayEntry, transferShortStay, dischargeShortStay, addShortStayBed,
  addDoctorNote, updateDoctorNote, setTreatmentPlan,
} from '../controllers/shortStayController';
import {
  getInventory,
  getInventoryItem,
  getInventoryItemHistory,
  createInventoryItem,
  updateInventoryItem,
  adjustStock,
  dispenseMedication,
  getInventoryCategories,
  getLowStockAlerts,
  getExpiringMedications,
  getPayerPricingRules,
  calculatePrice,
  getRevenueSummary,
  getPatientDrugHistory,
  getRefillsCalendar,
  createManualRefill,
  deleteManualReminder,
  recordPurchase,
  getPurchaseHistory,
  deletePurchase,
  getInventoryBatches,
  addBatch,
  stockTakeItem,
  updateBatchQuantity,
  updateBatchQuantities,
  getDispensingAnalytics,
  getExpiryCalendar,
  getPatientMedicationTimeline,
  searchInventoryMedications,
} from '../controllers/inventoryController';
import { importInventory } from '../controllers/inventoryImportController';
import {
  getSuppliers,
  getSupplierById,
  createSupplier,
  updateSupplier,
  deleteSupplier,
  getSupplierProducts,
} from '../controllers/supplierController';
import {
  getLabInventory,
  getLabInventoryItem,
  createLabInventoryItem,
  updateLabInventoryItem,
  adjustLabStock,
  useLabSupply,
  getLabInventoryCategories,
  getLowLabStockAlerts,
  getExpiringLabSupplies,
  getEquipmentCalibrationDue,
  recordCalibration,
  getLabTestCatalog,
  createLabTest,
  updateLabTest,
  getLabOrderParameters,
} from '../controllers/labInventoryController';
import {
  getLabAnalytics,
  getTestsPerPeriod,
  getTurnaroundTimeMetrics,
  getTestVolumeByType,
  getCriticalResultsStats,
  getDailyWorkload,
  exportAnalyticsCSV,
} from '../controllers/labAnalyticsController';
import {
  getPatientDocuments,
  uploadDocument,
  getDocument,
  deleteDocument,
} from '../controllers/documentsController';
import {
  getQCResults,
  recordQCResult,
  getLeveyJenningsData,
  getQCSummary,
  deleteQCResult,
} from '../controllers/labQCController';
import {
  getUserNotifications,
  createSelfNotification,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
  clearAllNotifications,
} from '../controllers/notificationsController';
import {
  sendMessage,
  getInbox,
  getThread,
  getUnreadCount,
  markAsRead,
  getMessageableUsers,
  deleteMessage,
} from '../controllers/messageController';
import {
  getDirectory,
  getProfile,
  updateMyProfile,
  followUser,
  unfollowUser,
  getFollowers,
  getFollowing,
  createKudos,
  getKudos,
  getFeed,
} from '../controllers/socialController';
import {
  getUnscheduledFollowUps,
  scheduleFollowUp,
  getFollowUpStats,
  skipFollowUp,
} from '../controllers/followUpController';
import { processFollowUpReminders } from '../services/followUpReminderService';
import {
  getFollowUpQueue,
  logFollowUpCall,
  getCallHistory,
} from '../controllers/nurseCallLogController';
import {
  getFollowUpTasks,
  completeTask as completeFollowUpTask,
  getDueTasks,
} from '../controllers/nurseFollowUpTaskController';
import {
  getNurseInventory,
  createNurseInventoryItem,
  updateNurseInventoryItem,
  recordNursePurchase,
  getNursePurchases,
} from '../controllers/nurseInventoryController';
import {
  listRequisitions,
  createRequisition,
  updateRequisition,
  deleteRequisition,
} from '../controllers/nurseRequisitionsController';
import {
  requestLink as portalRequestLink,
  staffSendLink as portalStaffSendLink,
  verify as portalVerify,
  passwordLogin as portalPasswordLogin,
  setPortalPassword,
  getMe as portalGetMe,
} from '../controllers/patientPortalController';
import { authenticateToken, authorizeRoles, enforcePatientOwnership, STAFF_ROLES } from '../middleware/auth';
import { authenticateBridge } from '../middleware/bridgeAuth';
import {
  getPendingWorklist,
  markWorklistPushed,
  orthancStudyWebhook,
  getStudiesByOrder,
  getViewerUrl,
} from '../controllers/imagingIntegrationController';
import {
  validateBody,
  loginSchema,
  registerSchema,
  changePasswordSchema,
  resetPasswordSchema,
  createPatientSchema,
  updatePatientSchema,
  createAppointmentSchema,
  uploadDocumentSchema,
  createMessageSchema,
  clinicalNoteSchema,
  updateProfileSchema,
  createKudosSchema,
} from '../utils/validation';
import notificationRoutes from './notifications';
import auditRoutes from './audit';
import accountantRoutes from './accountant';
import claimsRoutes from './claims';
import reminderRoutes from './reminders';
import quickbooksRoutes from './quickbooks';
import qbDataRoutes from './qbData';
import drugInteractionService from '../services/drugInteractionService';
import labResultsService from '../services/labResultsService';

const router = express.Router();

// Role buckets used to gate routes throughout this file. CLINICAL_STAFF
// is the union of all in-clinic staff — explicitly excludes 'patient' so
// patient self-service can't list every other patient's records.
const CLINICAL_STAFF = ['admin', 'doctor', 'nurse', 'receptionist', 'lab', 'imaging', 'pharmacist', 'pharmacy', 'pharmacy_tech', 'accountant'] as const;
const BILLING_STAFF = ['admin', 'accountant', 'receptionist'] as const;
// Roles that can read invoice/billing data (clinical staff need this for
// printing receipts and reviewing what was charged).
const BILLING_VIEWERS = ['admin', 'accountant', 'receptionist', 'doctor', 'nurse'] as const;

// Health check lives in index.ts (outside /api prefix) — see /health and /health/live

// Auth routes (with input validation)
// SECURITY: /auth/register is admin-only. The proper user-creation flows are
// POST /users (staff) and POST /patients (patient records) — both of which
// enforce role + payload guards. /auth/register is kept as an admin-only
// fallback because some scripts may still hit it, but it must never be
// reachable without authentication: an unauthenticated POST here can mint
// an admin account against any role in registerSchema's enum.
router.post('/auth/register', authenticateToken, authorizeRoles('admin'), validateBody(registerSchema), register);
router.post('/auth/login', validateBody(loginSchema), login);
router.post('/auth/logout', authenticateToken, logout);
router.post('/auth/logout-all', authenticateToken, logoutAll);
router.get('/auth/me', authenticateToken, getCurrentUser);
router.post('/auth/impersonate/:userId', authenticateToken, authorizeRoles('admin'), impersonateUser);
router.post('/auth/switch-to-demo/:role', authenticateToken, switchToDemoRole);
router.post('/auth/change-password', authenticateToken, validateBody(changePasswordSchema), changePassword);
router.post('/auth/request-reset', requestPasswordReset);
router.post('/auth/reset-password', validateBody(resetPasswordSchema), resetPassword);
router.get('/auth/login-history', authenticateToken, getLoginHistory);

// Patient portal (passwordless SMS access)
router.post('/patient-portal/request-link', portalRequestLink);
router.post('/patient-portal/verify', portalVerify);
router.post('/patient-portal/login', portalPasswordLogin);
router.post('/patient-portal/password', authenticateToken, authorizeRoles('patient'), setPortalPassword);
router.post('/patient-portal/staff-send', authenticateToken, authorizeRoles('receptionist', 'admin', 'accountant'), portalStaffSendLink);
router.get('/patient-portal/me', authenticateToken, portalGetMe);
// Portal records — scoped to the token's own patient; results follow the
// release rule (doctor reviewed, or 3 days after finalised).
router.get('/patient-portal/labs', authenticateToken, authorizeRoles('patient'), getPortalLabs);
router.get('/patient-portal/imaging', authenticateToken, authorizeRoles('patient'), getPortalImaging);
router.get('/patient-portal/medications', authenticateToken, authorizeRoles('patient'), getPortalMedications);
router.get('/patient-portal/appointments', authenticateToken, authorizeRoles('patient'), getPortalAppointments);
router.get('/patient-portal/bills', authenticateToken, authorizeRoles('patient'), getPortalBills);
router.get('/patient-portal/visits', authenticateToken, authorizeRoles('patient'), getPortalVisits);
// Patient ↔ front desk messages (patient side, then the staff inbox)
router.get('/patient-portal/messages', authenticateToken, authorizeRoles('patient'), getMyMessages);
router.post('/patient-portal/messages', authenticateToken, authorizeRoles('patient'), sendMyMessage);
router.get('/portal-messages', authenticateToken, authorizeRoles('receptionist', 'admin'), listConversations);
router.get('/portal-messages/:patient_id', authenticateToken, authorizeRoles('receptionist', 'admin'), getConversation);
router.post('/portal-messages/:patient_id', authenticateToken, authorizeRoles('receptionist', 'admin'), replyToPatient);

// Admin reports — also exposed to accountants for the financial dashboard.
import { getDoctorRevenue, getDoctorRevenueLines, getStaffActivityReport } from '../controllers/adminReportsController';
router.get('/admin/reports/staff-activity',       authenticateToken, getStaffActivityReport);
router.get('/admin/reports/doctor-revenue',       authenticateToken, authorizeRoles('admin', 'accountant'), getDoctorRevenue);
router.get('/admin/reports/doctor-revenue/lines', authenticateToken, authorizeRoles('admin', 'accountant'), getDoctorRevenueLines);

// Trend endpoints — daily aggregates that power the sparklines on each
// dashboard. One per dashboard area to keep response size small.
import { getAdminTrends, getLabTrends, getAccountantTrends, getPharmacyTrends, getImagingTrends, getDoctorTrends } from '../controllers/trendsController';
router.get('/admin/trends',      authenticateToken, authorizeRoles('admin'),                              getAdminTrends);
router.get('/lab/trends',        authenticateToken, authorizeRoles('lab', 'admin'),                       getLabTrends);
router.get('/accountant/trends', authenticateToken, authorizeRoles('accountant', 'admin'),                getAccountantTrends);
router.get('/pharmacy/trends',   authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech', 'admin'), getPharmacyTrends);
router.get('/imaging/trends',    authenticateToken, authorizeRoles('imaging', 'admin'),                   getImagingTrends);
router.get('/doctor/trends',     authenticateToken, authorizeRoles('doctor', 'admin'),                    getDoctorTrends);

// Admin clinic-operations task tracker
import { listAdminTasks, createAdminTask, updateAdminTask, deleteAdminTask } from '../controllers/adminTasksController';
router.get   ('/admin/tasks',      authenticateToken, authorizeRoles('admin', 'marketing'), listAdminTasks);
router.post  ('/admin/tasks',      authenticateToken, authorizeRoles('admin', 'marketing'), createAdminTask);
router.put   ('/admin/tasks/:id',  authenticateToken, authorizeRoles('admin', 'marketing'), updateAdminTask);
router.delete('/admin/tasks/:id',  authenticateToken, authorizeRoles('admin', 'marketing'), deleteAdminTask);

// Admin security routes
router.get('/admin/login-attempts', authenticateToken, authorizeRoles('admin'), getAllLoginAttempts);
router.get('/admin/breakglass-alerts', authenticateToken, authorizeRoles('admin'), getBreakglassAlerts);
router.post('/admin/unlock-account/:userId', authenticateToken, authorizeRoles('admin'), unlockAccount);
router.post('/admin/force-password-reset/:userId', authenticateToken, authorizeRoles('admin'), forcePasswordReset);

// Notification routes (user-specific)
router.get('/notifications', authenticateToken, getUserNotifications);
router.post('/notifications', authenticateToken, createSelfNotification);
router.put('/notifications/:id/read', authenticateToken, markNotificationRead);
router.put('/notifications/read-all', authenticateToken, markAllNotificationsRead);
router.delete('/notifications/:id', authenticateToken, deleteNotification);
router.delete('/notifications', authenticateToken, clearAllNotifications);

// Messaging routes (with input validation)
router.post('/messages', authenticateToken, authorizeRoles(...STAFF_ROLES), validateBody(createMessageSchema), sendMessage);
router.get('/messages/inbox', authenticateToken, authorizeRoles(...STAFF_ROLES), getInbox);
router.get('/messages/unread-count', authenticateToken, authorizeRoles(...STAFF_ROLES), getUnreadCount);
router.get('/messages/users', authenticateToken, authorizeRoles(...STAFF_ROLES), getMessageableUsers);
router.get('/messages/thread/:otherUserId', authenticateToken, authorizeRoles(...STAFF_ROLES), getThread);
router.put('/messages/:messageId/read', authenticateToken, authorizeRoles(...STAFF_ROLES), markAsRead);
router.delete('/messages/:messageId', authenticateToken, authorizeRoles(...STAFF_ROLES), deleteMessage);

// Social / Profile routes (staff-only engagement layer — patients excluded).
// authorizeRoles(...STAFF_ROLES) keeps patients out; super admins bypass.
router.get('/feed', authenticateToken, authorizeRoles(...STAFF_ROLES), getFeed);
router.get('/profiles/directory', authenticateToken, authorizeRoles(...STAFF_ROLES), getDirectory);
router.put('/profiles/me', authenticateToken, authorizeRoles(...STAFF_ROLES), validateBody(updateProfileSchema), updateMyProfile);
router.post('/kudos', authenticateToken, authorizeRoles(...STAFF_ROLES), validateBody(createKudosSchema), createKudos);
// Parameterized routes go last so 'directory'/'me' aren't captured as :userId.
router.get('/profiles/:userId', authenticateToken, authorizeRoles(...STAFF_ROLES), getProfile);
router.get('/profiles/:userId/followers', authenticateToken, authorizeRoles(...STAFF_ROLES), getFollowers);
router.get('/profiles/:userId/following', authenticateToken, authorizeRoles(...STAFF_ROLES), getFollowing);
router.get('/profiles/:userId/kudos', authenticateToken, authorizeRoles(...STAFF_ROLES), getKudos);
router.post('/profiles/:userId/follow', authenticateToken, authorizeRoles(...STAFF_ROLES), followUser);
router.delete('/profiles/:userId/follow', authenticateToken, authorizeRoles(...STAFF_ROLES), unfollowUser);

// VoIP routes (internal voice calls between staff)
import {
  heartbeat, getPresence, createCall, getIncoming,
  answerCall, declineCall, cancelCall, endCall,
  getCallStatus, sendSignal, getSignals,
  getCallHistory as getVoipCallHistory,
} from '../controllers/voipController';

router.post('/voip/heartbeat',              authenticateToken, authorizeRoles(...STAFF_ROLES), heartbeat);
router.get('/voip/presence',                authenticateToken, authorizeRoles(...STAFF_ROLES), getPresence);
router.post('/voip/calls',                  authenticateToken, authorizeRoles(...STAFF_ROLES), createCall);
router.get('/voip/incoming',                authenticateToken, authorizeRoles(...STAFF_ROLES), getIncoming);
router.get('/voip/history',                 authenticateToken, authorizeRoles(...STAFF_ROLES), getVoipCallHistory);
router.post('/voip/calls/:callId/answer',   authenticateToken, authorizeRoles(...STAFF_ROLES), answerCall);
router.post('/voip/calls/:callId/decline',  authenticateToken, authorizeRoles(...STAFF_ROLES), declineCall);
router.post('/voip/calls/:callId/cancel',   authenticateToken, authorizeRoles(...STAFF_ROLES), cancelCall);
router.post('/voip/calls/:callId/end',      authenticateToken, authorizeRoles(...STAFF_ROLES), endCall);
router.get('/voip/calls/:callId/status',    authenticateToken, authorizeRoles(...STAFF_ROLES), getCallStatus);
router.post('/voip/calls/:callId/signal',   authenticateToken, authorizeRoles(...STAFF_ROLES), sendSignal);
router.get('/voip/calls/:callId/signals',   authenticateToken, authorizeRoles(...STAFF_ROLES), getSignals);

// Get active doctors (for nurses to select when ordering labs)
router.get('/users/doctors', authenticateToken, authorizeRoles('nurse', 'doctor', 'admin', 'receptionist'), getActiveDoctors);
router.get('/users/lab-reviewers', authenticateToken, authorizeRoles('lab', 'admin'), getActiveLabReviewers);

// User Management routes (Admin only)
// Receptionist can list + create staff (read-only on the list; cannot create admins — enforced in controller)
router.get('/users', authenticateToken, authorizeRoles('admin', 'receptionist'), getAllUsers);
router.get('/users/:id', authenticateToken, authorizeRoles('admin'), getUserById);
router.post('/users', authenticateToken, authorizeRoles('admin', 'receptionist'), createUser);
router.put('/users/me/phone', authenticateToken, authorizeRoles(...STAFF_ROLES), updateMyPhone);
router.put('/users/:id', authenticateToken, authorizeRoles('admin'), updateUser);
router.delete('/users/:id', authenticateToken, authorizeRoles('admin'), deleteUser);
router.post('/users/:id/activate', authenticateToken, authorizeRoles('admin'), activateUser);
router.post('/users/:id/reset-password', authenticateToken, authorizeRoles('admin', 'receptionist'), resetUserPassword);

// Patient routes (with input validation)
// Static /patients/* paths MUST come before /patients/:id so Express
// doesn't swallow "check-duplicates" as an id parameter.
router.get('/patients/check-duplicates', authenticateToken, authorizeRoles('receptionist', 'admin', 'nurse', 'pharmacy', 'pharmacist', 'pharmacy_tech', 'lab', 'office_manager'), checkDuplicates);
router.post('/patients', authenticateToken, authorizeRoles('doctor', 'nurse', 'admin', 'receptionist', 'pharmacy', 'pharmacist', 'pharmacy_tech', 'lab', 'imaging'), validateBody(createPatientSchema), createPatient);
router.get('/patients',                 authenticateToken, authorizeRoles(...CLINICAL_STAFF), getPatients);
// Duplicate-patient cleanup (registered before /patients/:id so "duplicates"/"merge" aren't treated as an id)
router.get('/patients/duplicates',      authenticateToken, authorizeRoles('admin', 'office_manager'), getDuplicateCandidates);
router.post('/patients/merge',          authenticateToken, authorizeRoles('admin'), mergePatients);
router.get('/patients/:id',             authenticateToken, authorizeRoles(...CLINICAL_STAFF), getPatientById);
router.put('/patients/:id',             authenticateToken, authorizeRoles('doctor', 'nurse', 'admin', 'receptionist'), validateBody(updatePatientSchema), updatePatient);
router.get('/patients/:id/summary',     authenticateToken, authorizeRoles(...CLINICAL_STAFF), getPatientSummary);
router.get('/patients/:id/medication-interactions', authenticateToken, authorizeRoles('doctor', 'nurse', 'pharmacist', 'pharmacy', 'pharmacy_tech', 'admin'), getMedicationInteractions);
router.get('/patients/:id/ai-summary',  authenticateToken, authorizeRoles('receptionist', 'admin', 'nurse', 'doctor'), getAISummary);
router.get('/patients/:id/suggested-tests', authenticateToken, authorizeRoles('nurse', 'doctor', 'admin'), getPatientTestSuggestions);

// Encounter routes
router.post('/encounters',              authenticateToken, authorizeRoles('doctor', 'nurse', 'lab', 'pharmacist', 'pharmacy_tech'), createEncounter);
router.get('/encounters',               authenticateToken, authorizeRoles(...CLINICAL_STAFF), getEncounters);
router.get('/encounters/:id',           authenticateToken, authorizeRoles(...CLINICAL_STAFF), getEncounterById);
router.get('/encounters/:id/details',  authenticateToken, authorizeRoles(...CLINICAL_STAFF, 'receptionist'), getEncounterDetails);
router.put('/encounters/:id', authenticateToken, authorizeRoles('doctor', 'nurse', 'receptionist'), updateEncounter);
router.patch('/encounters/:id/chief-complaint', authenticateToken, authorizeRoles('nurse', 'receptionist'), updateChiefComplaint);
router.post('/encounters/:id/self-pay-tier', authenticateToken, authorizeRoles('doctor', 'admin'), setSelfPayTier);
router.post('/encounters/:id/billing-payer',  authenticateToken, authorizeRoles('doctor', 'admin'), setBillingPayer);
router.post('/encounters/diagnoses', authenticateToken, authorizeRoles('doctor', 'admin'), addDiagnosis);
router.delete('/encounters/diagnoses/:id', authenticateToken, authorizeRoles('doctor', 'admin'), deleteDiagnosis);

// Appointment routes (with input validation)
// Booking/changing appointments: front desk and clinicians only.
const APPOINTMENT_WRITERS = ['receptionist', 'admin', 'doctor', 'nurse'];
router.post('/appointments', authenticateToken, authorizeRoles(...APPOINTMENT_WRITERS), validateBody(createAppointmentSchema), createAppointment);
router.get('/appointments', authenticateToken, authorizeRoles(...CLINICAL_STAFF, 'patient'), enforcePatientOwnership, getAppointments);
router.get('/appointments/today', authenticateToken, authorizeRoles(...STAFF_ROLES), getTodayAppointments);
router.put('/appointments/:id', authenticateToken, authorizeRoles(...APPOINTMENT_WRITERS), validateBody(createAppointmentSchema.partial()), updateAppointment);
router.post('/appointments/:id/cancel', authenticateToken, authorizeRoles(...APPOINTMENT_WRITERS), cancelAppointment);
router.post('/appointments/:id/no-show', authenticateToken, authorizeRoles(...APPOINTMENT_WRITERS), markNoShow);

// Home visits: booked as appointments with location_type 'home'.
router.get('/home-visits', authenticateToken, authorizeRoles('doctor', 'nurse', 'receptionist', 'admin'), listHomeVisits);
router.post('/home-visits/:id/start', authenticateToken, authorizeRoles('doctor', 'nurse', 'admin'), startHomeVisit);
router.post('/home-visits/:id/on-my-way', authenticateToken, authorizeRoles('doctor', 'nurse', 'admin'), homeVisitOnMyWay);

// Patients by doctor (head nurse's view): who each doctor saw + missed appointments. Read-only.
router.get('/reports/doctor-patients', authenticateToken, authorizeRoles('nurse', 'admin'), getDoctorPatientsReport);

// Medicine delivery (home care phase 2): the pharmacy runs it; doctors and
// nurses can see where a patient's medicines are.
const DELIVERY_RUNNERS = ['pharmacy', 'pharmacist', 'pharmacy_tech', 'admin'] as const;
router.get('/deliveries', authenticateToken, authorizeRoles(...DELIVERY_RUNNERS, 'doctor', 'nurse'), listDeliveries);
router.get('/deliveries/:id', authenticateToken, authorizeRoles(...DELIVERY_RUNNERS, 'doctor', 'nurse'), getDelivery);
router.post('/deliveries', authenticateToken, authorizeRoles(...DELIVERY_RUNNERS), createDelivery);
router.put('/deliveries/:id', authenticateToken, authorizeRoles(...DELIVERY_RUNNERS), updateDelivery);
router.post('/deliveries/:id/status', authenticateToken, authorizeRoles(...DELIVERY_RUNNERS), setDeliveryStatus);
router.post('/deliveries/:id/collect', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'admin'), collectDeliveryPayment);

// Medication routes
router.post('/medications', authenticateToken, authorizeRoles('doctor', 'admin'), prescribeMedication);
router.get('/medications/patient/:patient_id', authenticateToken, authorizeRoles(...CLINICAL_STAFF, 'patient'), enforcePatientOwnership, getPatientMedications);
router.put('/medications/:id', authenticateToken, authorizeRoles('doctor', 'admin'), updateMedication);
router.post('/medications/:id/discontinue', authenticateToken, authorizeRoles('doctor', 'admin'), discontinueMedication);
router.post('/medications/check-allergies', authenticateToken, authorizeRoles('doctor', 'nurse'), checkAllergies);

// Workflow routes - Receptionist
router.post('/workflow/check-in', authenticateToken, authorizeRoles('receptionist', 'pharmacy', 'pharmacist', 'pharmacy_tech', 'lab', 'imaging', 'nurse', 'admin'), checkInPatient);
router.post('/workflow/assign-room', authenticateToken, authorizeRoles('receptionist', 'nurse'), assignRoom);
router.post('/workflow/assign-nurse', authenticateToken, authorizeRoles('receptionist'), assignNurse);
router.post('/workflow/assign-doctor', authenticateToken, authorizeRoles('receptionist'), assignDoctor);
router.get('/workflow/queue', authenticateToken, authorizeRoles('receptionist', 'nurse', 'doctor'), getPatientQueue);
router.get('/workflow/completed-encounters', authenticateToken, authorizeRoles('receptionist', 'nurse', 'doctor', 'admin'), getCompletedEncounters);
router.get('/workflow/rooms', authenticateToken, getAvailableRooms);
router.get('/workflow/nurses', authenticateToken, authorizeRoles('receptionist', 'doctor', 'admin'), getAvailableNurses);
router.get('/workflow/doctors', authenticateToken, authorizeRoles('receptionist'), getAvailableDoctors);
router.post('/workflow/release-room', authenticateToken, authorizeRoles('doctor', 'nurse', 'receptionist', 'lab', 'admin', 'accountant'), releaseRoom);
router.post('/workflow/release-to-nurse', authenticateToken, authorizeRoles('lab', 'pharmacy', 'pharmacist', 'pharmacy_tech', 'imaging', 'nurse', 'doctor', 'admin'), releaseToNurse);

// Workflow routes - Receptionist alerts
router.get('/workflow/receptionist/alerts', authenticateToken, authorizeRoles('receptionist'), getReceptionistAlerts);
router.post('/workflow/alerts/:alert_id/read', authenticateToken, markAlertAsRead);
router.get('/workflow/alerts/:alert_id/details', authenticateToken, authorizeRoles('nurse', 'doctor', 'admin'), getAlertDetails);
router.post('/workflow/follow-up/reschedule', authenticateToken, authorizeRoles('nurse', 'admin'), rescheduleFollowUp);

// Workflow routes - Receptionist checkout
router.post('/workflow/checkout', authenticateToken, authorizeRoles('receptionist'), checkoutPatient);

// Workflow routes - Nurse
router.post('/workflow/nurse/start', authenticateToken, authorizeRoles('nurse'), nurseStartEncounter);
// Doctors only on home visits (checked in addVitalSigns).
router.post('/workflow/nurse/vitals', authenticateToken, authorizeRoles('nurse', 'doctor'), addVitalSigns);
router.get('/workflow/vitals-history/:patient_id', authenticateToken, authorizeRoles(...CLINICAL_STAFF), getVitalSignsHistory);
router.post('/workflow/nurse/alert-doctor', authenticateToken, authorizeRoles('nurse'), alertDoctor);
router.post('/workflow/nurse/triage-priority', authenticateToken, authorizeRoles('nurse'), updateTriagePriority);
router.post('/workflow/nurse/administer-medication', authenticateToken, authorizeRoles('nurse'), recordMedicationAdministration);
router.get('/workflow/nurse/notifications', authenticateToken, authorizeRoles('nurse'), getNurseNotifications);
router.get('/workflow/nurse/patients', authenticateToken, authorizeRoles('nurse'), getNurseAssignedPatients);

// Workflow routes - Doctor
router.post('/workflow/doctor/start', authenticateToken, authorizeRoles('doctor', 'admin'), doctorStartEncounter);
router.get('/workflow/doctor/rooms', authenticateToken, authorizeRoles('doctor', 'admin'), getEncountersByRoom);
router.post('/workflow/doctor/complete-encounter', authenticateToken, authorizeRoles('doctor', 'admin'), doctorCompleteEncounter);

// Clinical notes routes (with input validation)
router.post('/clinical-notes', authenticateToken, authorizeRoles('doctor', 'nurse', 'receptionist'), validateBody(clinicalNoteSchema), createClinicalNote);
router.get('/clinical-notes/encounter/:encounter_id', authenticateToken, authorizeRoles(...STAFF_ROLES), getEncounterNotes);
router.get('/clinical-notes/patient/:patient_id', authenticateToken, authorizeRoles(...STAFF_ROLES), getPatientNotes);
router.put('/clinical-notes/:id', authenticateToken, authorizeRoles('doctor', 'nurse', 'receptionist'), validateBody(clinicalNoteSchema.partial()), updateClinicalNote);
router.post('/clinical-notes/:id/sign', authenticateToken, authorizeRoles('doctor', 'admin'), signClinicalNote);
router.get('/clinical-notes/encounter/:encounter_id/signed', authenticateToken, authorizeRoles(...STAFF_ROLES), getSignedNotes);

// Orders routes - Lab
router.post('/orders/lab', authenticateToken, authorizeRoles('doctor', 'nurse', 'lab'), createLabOrder);
router.get('/orders/lab', authenticateToken, authorizeRoles(...CLINICAL_STAFF, 'patient'), enforcePatientOwnership, getLabOrders);
// Pending-verification queue MUST be registered before the :id routes below,
// otherwise Express interprets "pending-verification" as an :id parameter.
router.get('/orders/lab/pending-verification', authenticateToken, authorizeRoles('lab', 'admin'), getPendingVerificationQueue);
// Lab staff update; doctors may only cancel (enforced in the controller).
router.put('/orders/lab/:id', authenticateToken, authorizeRoles('lab', 'doctor', 'admin'), updateLabOrder);
router.post('/orders/lab/:id/defer', authenticateToken, authorizeRoles('lab', 'admin'), deferLabOrder);
router.post('/orders/lab/:id/verify', authenticateToken, authorizeRoles('lab', 'admin'), verifyLabResult);
router.post('/orders/lab/:id/reject', authenticateToken, authorizeRoles('lab', 'admin'), rejectLabResult);
router.post('/orders/lab/:id/delete-result', authenticateToken, authorizeRoles('lab', 'admin'), deleteLabResult);
router.get('/orders/lab/:id/audit', authenticateToken, authorizeRoles('lab', 'doctor', 'nurse', 'admin'), getLabResultAudit);

// Orders routes - Imaging (nurses can create for verbal orders)
router.get('/orders/imaging/lab-check', authenticateToken, authorizeRoles('doctor', 'nurse', 'imaging'), checkImagingNameIsLab);
router.post('/orders/imaging', authenticateToken, authorizeRoles('doctor', 'nurse', 'imaging'), createImagingOrder);
router.get('/orders/imaging', authenticateToken, authorizeRoles(...CLINICAL_STAFF, 'patient'), enforcePatientOwnership, getImagingOrders);
// Imaging staff update; doctors may only cancel (enforced in the controller).
router.put('/orders/imaging/:id', authenticateToken, authorizeRoles('imaging', 'doctor', 'admin'), updateImagingOrder);

// Imaging integration routes — frontend
router.get('/imaging/studies/by-order/:order_id', authenticateToken, authorizeRoles(...STAFF_ROLES), getStudiesByOrder);
router.get('/imaging/studies/:id/viewer-url', authenticateToken, authorizeRoles(...STAFF_ROLES), getViewerUrl);

// Imaging integration routes — bridge (X-Bridge-Key auth, no JWT)
router.get('/imaging/integration/pending-worklist', authenticateBridge, getPendingWorklist);
router.post('/imaging/integration/orders/:id/worklist-pushed', authenticateBridge, markWorklistPushed);
router.post('/webhooks/orthanc/study', authenticateBridge, orthancStudyWebhook);

// Orders routes - Pharmacy
router.post('/orders/pharmacy', authenticateToken, authorizeRoles('doctor', 'admin', 'pharmacy', 'pharmacist', 'pharmacy_tech'), createPharmacyOrder);
router.get('/orders/pharmacy', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech', 'doctor', 'nurse', 'admin'), getPharmacyOrders);
router.get('/orders/pharmacy/:id/activity', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech', 'admin'), getPharmacyOrderActivity);
router.put('/orders/pharmacy/:id/payment-mode', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech', 'admin'), setPharmacyOrderPaymentMode);
router.put('/orders/pharmacy/:id', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech', 'admin', 'doctor', 'nurse'), updatePharmacyOrder);
router.post('/orders/pharmacy/:id/refill', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech', 'receptionist', 'admin', 'doctor'), processRefill);
router.post('/orders/pharmacy/:id/return', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'admin'), processReturn);

// Get all orders for an encounter
router.get('/orders/encounter/:encounter_id', authenticateToken, authorizeRoles(...STAFF_ROLES), getAllEncounterOrders);

// Get doctor alerts - recently completed results
router.get('/orders/doctor-alerts', authenticateToken, authorizeRoles('doctor', 'admin'), getDoctorAlerts);
router.post('/orders/lab/:id/doctor-review', authenticateToken, authorizeRoles('doctor', 'admin'), doctorReviewLabResult);
router.get('/orders/doctor-delinquent', authenticateToken, authorizeRoles('doctor', 'admin'), getDoctorDelinquent);

// Lab test sets - reusable bundles of labs (BIGPAY Screening, Olams Pre-Employment, etc.)
// Nurses can read and apply lab sets (useful when entering labs on behalf
// of a doctor for walk-in screenings) but not create or delete — that's
// reserved for doctors and admins so the clinic's set catalog stays curated.
router.get('/lab-test-sets', authenticateToken, authorizeRoles('doctor', 'nurse', 'admin'), getLabTestSets);
router.post('/lab-test-sets/:id/apply', authenticateToken, authorizeRoles('doctor', 'nurse', 'admin'), applyLabTestSet);
router.post('/lab-test-sets', authenticateToken, authorizeRoles('doctor', 'admin'), createLabTestSet);
router.delete('/lab-test-sets/:id', authenticateToken, authorizeRoles('doctor', 'admin'), deleteLabTestSet);

// Payer sources routes - Corporate Clients
router.get('/payer-sources/corporate-clients', authenticateToken, getCorporateClients);
router.post('/payer-sources/corporate-clients', authenticateToken, authorizeRoles('admin'), createCorporateClient);
router.put('/payer-sources/corporate-clients/:id', authenticateToken, authorizeRoles('admin'), updateCorporateClient);
router.delete('/payer-sources/corporate-clients/:id', authenticateToken, authorizeRoles('admin'), deleteCorporateClient);

// Payer sources routes - Insurance Providers
router.get('/payer-sources/insurance-providers', authenticateToken, getInsuranceProviders);
router.post('/payer-sources/insurance-providers', authenticateToken, authorizeRoles('admin'), createInsuranceProvider);
router.put('/payer-sources/insurance-providers/:id', authenticateToken, authorizeRoles('admin'), updateInsuranceProvider);
router.delete('/payer-sources/insurance-providers/:id', authenticateToken, authorizeRoles('admin'), deleteInsuranceProvider);

// Get patient payer sources
router.get('/payer-sources/patient/:patient_id', authenticateToken, authorizeRoles(...CLINICAL_STAFF), getPatientPayerSources);
router.put('/payer-sources/patient/:patient_id', authenticateToken, authorizeRoles(...CLINICAL_STAFF), updatePatientPayerSources);

// Staff health-package benefit (cap + live usage) for staff-payer patients
router.get('/staff-benefits/patient/:patient_id', authenticateToken, authorizeRoles(...CLINICAL_STAFF), getStaffBenefit);
router.put('/staff-benefits/patient/:patient_id', authenticateToken, authorizeRoles(...CLINICAL_STAFF), upsertStaffBenefit);

// Invoice routes
router.get('/invoices',                         authenticateToken, authorizeRoles(...BILLING_VIEWERS), getAllInvoices);
router.get('/invoices/unbilled-payer',          authenticateToken, authorizeRoles(...BILLING_STAFF), getUnbilledPayerInvoices);
router.get('/invoices/pending-payments',        authenticateToken, authorizeRoles(...BILLING_VIEWERS), getPendingPayments);
router.post('/invoices/special',                authenticateToken, authorizeRoles(...BILLING_STAFF), createSpecialInvoice);
router.get('/invoices/:id',                     authenticateToken, authorizeRoles(...BILLING_VIEWERS), getInvoiceById);
router.get('/invoices/patient/:patient_id/statement', authenticateToken, authorizeRoles(...BILLING_VIEWERS), getPatientStatement);
router.get('/invoices/patient/:patient_id',     authenticateToken, authorizeRoles(...BILLING_VIEWERS), getInvoicesByPatient);
router.get('/invoices/encounter/:encounter_id', authenticateToken, authorizeRoles(...BILLING_VIEWERS), getInvoiceByEncounter);
router.post('/invoices', authenticateToken, authorizeRoles('receptionist', 'admin'), createOrGetInvoice);
router.put('/invoices/:id', authenticateToken, authorizeRoles(...BILLING_STAFF), updateInvoice);
router.post('/invoices/:id/defer-payment', authenticateToken, authorizeRoles(...BILLING_STAFF), deferPayment);
router.post('/invoices/:id/submit-to-payer', authenticateToken, authorizeRoles(...BILLING_STAFF), submitInvoiceToPayer);
router.post('/invoices/:id/settle-payer', authenticateToken, authorizeRoles(...BILLING_STAFF), settlePayerInvoice);

// Receipts
router.get('/receipts', authenticateToken, authorizeRoles('receptionist', 'admin', 'accountant'), getAllReceipts);
router.get('/receipts/:id', authenticateToken, authorizeRoles('receptionist', 'admin', 'accountant'), getReceiptById);

// Clinic routes
import { getAllClinics, getClinicPricing, updateClinicPricing, createClinic, updateClinic, deactivateClinic } from '../controllers/clinicController';
router.get('/clinics', authenticateToken, getAllClinics);
router.get('/clinics/pricing', authenticateToken, getClinicPricing);
router.put('/clinics/:id/pricing', authenticateToken, authorizeRoles('admin'), updateClinicPricing);
router.post('/clinics', authenticateToken, authorizeRoles('admin', 'receptionist'), createClinic);
router.put('/clinics/:id', authenticateToken, authorizeRoles('admin', 'receptionist'), updateClinic);
router.delete('/clinics/:id', authenticateToken, authorizeRoles('admin'), deactivateClinic);

// Charge Master routes
router.get('/charge-master', authenticateToken, getAllCharges);
router.get('/charge-master/payers', authenticateToken, getAllPayers);
router.get('/charge-master/payer-schedule/:payer_type/:payer_id', authenticateToken, authorizeRoles('admin', 'receptionist', 'office_manager'), getPayerSchedule);
router.put('/charge-master/payer-schedule/:payer_type/:payer_id', authenticateToken, authorizeRoles('admin', 'receptionist', 'office_manager'), upsertPayerSchedule);
router.post('/charge-master', authenticateToken, authorizeRoles('admin', 'receptionist', 'office_manager'), createCharge);
router.put('/charge-master/:id', authenticateToken, authorizeRoles('admin', 'receptionist', 'office_manager'), updateCharge);
router.get('/charge-master/:id/payer-prices', authenticateToken, authorizeRoles('admin', 'receptionist', 'office_manager'), getPayerPricesForCharge);
router.put('/charge-master/:id/payer-prices', authenticateToken, authorizeRoles('admin', 'receptionist', 'office_manager'), upsertPayerPricesForCharge);

// Invoice Items routes
router.get('/invoice-items/:invoice_id', authenticateToken, authorizeRoles(...BILLING_VIEWERS), getInvoiceItems);
router.post('/invoice-items', authenticateToken, authorizeRoles('doctor', 'nurse', 'receptionist', 'admin'), addChargeToInvoice);
router.put('/invoice-items/:id', authenticateToken, authorizeRoles(...BILLING_STAFF), updateInvoiceItem);
router.delete('/invoice-items/:id', authenticateToken, authorizeRoles(...BILLING_STAFF), removeInvoiceItem);

// Department Routing routes
router.post('/department-routing', authenticateToken, authorizeRoles('nurse', 'doctor', 'receptionist', 'lab', 'pharmacist', 'pharmacy_tech'), routePatientToDepartment);
router.get('/department-routing/:department/queue', authenticateToken, authorizeRoles(...STAFF_ROLES), getDepartmentQueue);
router.get('/department-routing/:department/walk-ins', authenticateToken, authorizeRoles(...STAFF_ROLES), getDepartmentWalkIns);
router.put('/department-routing/:id/status', authenticateToken, authorizeRoles(...STAFF_ROLES), updateRoutingStatus);
router.get('/department-routing/encounter/:encounter_id', authenticateToken, authorizeRoles(...STAFF_ROLES), getPatientRoutingHistory);
router.post('/department-routing/:id/cancel', authenticateToken, authorizeRoles('nurse', 'doctor'), cancelRouting);
router.get('/pharmacy/walk-ins', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech'), getPharmacyWalkIns);
router.post('/pharmacy/walk-in-dispense', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech'), dispenseWalkInOrder);

// Search routes
router.get('/search/patients',   authenticateToken, authorizeRoles(...CLINICAL_STAFF), searchPatients);
router.get('/search/encounters', authenticateToken, authorizeRoles(...CLINICAL_STAFF), searchEncounters);
router.get('/search/quick',      authenticateToken, authorizeRoles(...CLINICAL_STAFF), quickSearch);

// Nurse Procedures routes
router.post('/nurse-procedures', authenticateToken, authorizeRoles('doctor', 'nurse'), orderNurseProcedure);
router.get('/nurse-procedures', authenticateToken, authorizeRoles('nurse', 'doctor'), getNurseProcedures);
router.get('/nurse-procedures/available', authenticateToken, authorizeRoles('doctor', 'nurse'), getAvailableNurseProcedures);
router.post('/nurse-procedures/:id/start', authenticateToken, authorizeRoles('nurse'), startNurseProcedure);
router.post('/nurse-procedures/:id/complete', authenticateToken, authorizeRoles('nurse'), completeNurseProcedure);
router.put('/nurse-procedures/:id', authenticateToken, authorizeRoles('nurse', 'doctor'), updateNurseProcedure);
router.post('/nurse-procedures/:id/cancel', authenticateToken, authorizeRoles('doctor', 'nurse'), cancelNurseProcedure);

// H&P (History & Physical) routes
router.get('/hp/:encounter_id', authenticateToken, authorizeRoles('nurse', 'doctor'), getHP);
router.post('/hp/save', authenticateToken, authorizeRoles('nurse', 'doctor'), saveHPSection);
router.get('/hp/:encounter_id/status', authenticateToken, authorizeRoles('nurse', 'doctor'), getHPStatus);
router.post('/hp/:encounter_id/sign', authenticateToken, authorizeRoles('doctor', 'admin'), signSOAP);
router.get('/hp/:encounter_id/addenda', authenticateToken, authorizeRoles('doctor', 'nurse', 'admin'), getAddenda);
router.post('/hp/:encounter_id/addenda', authenticateToken, authorizeRoles('doctor', 'admin'), addAddendum);
router.post('/hp/parse-dictation', authenticateToken, authorizeRoles('nurse', 'doctor'), parseDictation);
router.post('/hp/transcribe',      authenticateToken, authorizeRoles('nurse', 'doctor'), transcribeAudio);
router.post('/hp/polish-section',  authenticateToken, authorizeRoles('nurse', 'doctor'), polishSection);

// System Updates / Roadmap routes (public read access)
router.get('/system-updates', getSystemUpdates);
router.get('/system-updates/stats', getUpdateStats);
router.post('/system-updates', authenticateToken, authorizeRoles('admin'), createSystemUpdate);
router.put('/system-updates/:id', authenticateToken, authorizeRoles('admin'), updateSystemUpdate);
router.delete('/system-updates/:id', authenticateToken, authorizeRoles('admin'), deleteSystemUpdate);

// Short Stay Unit routes
// Short Stay Unit: bed board, admission, obs, entries, transfer, discharge.
// Nurses admit too (the nurse dashboard's "assign" used to 403 for them).
const SHORT_STAY_STAFF = ['doctor', 'nurse', 'admin'] as const;
router.get('/short-stay/beds', authenticateToken, authorizeRoles(...SHORT_STAY_STAFF), getShortStayBeds);
router.post('/short-stay/beds', authenticateToken, authorizeRoles('admin'), addShortStayBed);
router.post('/short-stay/assign', authenticateToken, authorizeRoles(...SHORT_STAY_STAFF), assignBed);
router.post('/short-stay/release/:bed_id', authenticateToken, authorizeRoles(...SHORT_STAY_STAFF), releaseBed);
router.get('/short-stay/encounter/:encounter_id', authenticateToken, authorizeRoles(...SHORT_STAY_STAFF), getEncounterShortStayHistory);
router.get('/short-stay/history', authenticateToken, authorizeRoles(...SHORT_STAY_STAFF), getShortStayHistory);
router.get('/short-stay/stays/:id', authenticateToken, authorizeRoles(...SHORT_STAY_STAFF), getShortStay);
router.put('/short-stay/stays/:id', authenticateToken, authorizeRoles(...SHORT_STAY_STAFF), updateShortStay);
router.post('/short-stay/stays/:id/entries', authenticateToken, authorizeRoles(...SHORT_STAY_STAFF), addShortStayEntry);
router.post('/short-stay/stays/:id/transfer', authenticateToken, authorizeRoles(...SHORT_STAY_STAFF), transferShortStay);
router.post('/short-stay/stays/:id/discharge', authenticateToken, authorizeRoles(...SHORT_STAY_STAFF), dischargeShortStay);
// Doctors only: stay notes (progress / procedure / discharge summary) and the treatment plan.
router.post('/short-stay/stays/:id/notes', authenticateToken, authorizeRoles('doctor', 'admin'), addDoctorNote);
router.put('/short-stay/notes/:noteId', authenticateToken, authorizeRoles('doctor', 'admin'), updateDoctorNote);
router.put('/short-stay/stays/:id/plan', authenticateToken, authorizeRoles('doctor', 'admin'), setTreatmentPlan);

// Pharmacy Inventory routes
router.get('/inventory', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech', 'admin'), getInventory);
router.post('/inventory/import', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'admin'), importInventory);
router.get('/inventory/categories', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech', 'admin'), getInventoryCategories);
router.get('/inventory/search', authenticateToken, searchInventoryMedications);
router.get('/inventory/low-stock', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech', 'admin'), getLowStockAlerts);
router.get('/inventory/expiring', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech', 'admin'), getExpiringMedications);
router.get('/inventory/expiry-calendar', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech', 'admin'), getExpiryCalendar);
// Static /inventory/* paths MUST come before /inventory/:id so Express
// doesn't swallow "purchases", "dispense", etc. as an id parameter.
router.get('/inventory/purchases', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech', 'admin'), getPurchaseHistory);
router.delete('/inventory/purchases/:id', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'admin'), deletePurchase);
router.post('/inventory/dispense', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech'), dispenseMedication);
router.post('/inventory/purchase', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'admin'), recordPurchase);
router.get('/inventory/:id/history', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech', 'admin'), getInventoryItemHistory);
router.get('/inventory/:id', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech', 'admin'), getInventoryItem);
router.post('/inventory', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'admin'), createInventoryItem);
router.put('/inventory/:id', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'admin'), updateInventoryItem);
router.post('/inventory/:id/adjust', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech', 'admin'), adjustStock);
router.get('/inventory/:id/batches', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech', 'admin'), getInventoryBatches);
router.post('/inventory/:id/batches', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'admin'), addBatch);
router.post('/inventory/:id/stock-take', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'admin'), stockTakeItem);
router.put('/inventory/:id/batches', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'admin'), updateBatchQuantities);
router.put('/inventory/:id/batches/:batchId', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'admin'), updateBatchQuantity);

// Analytics routes
router.get('/analytics/dispensing', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech', 'admin'), getDispensingAnalytics);

// AI routes for pharmacy
router.get('/ai/status', authenticateToken, getAIStatus);
router.post('/ai/drug-interactions', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'doctor', 'admin'), explainDrugInteraction);
router.post('/ai/dosage-verify', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'doctor', 'admin'), verifyDosage);
router.post('/ai/substitutions', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'doctor', 'admin'), suggestSubstitutions);
router.post('/ai/counseling', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'admin'), generateCounseling);
router.post('/ai/voice-command', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'admin'), parseVoiceCommand);
router.post('/ai/triage-suggest', authenticateToken, authorizeRoles('nurse', 'doctor', 'admin'), suggestTriagePriority);
router.post('/ai/test-suggest', authenticateToken, authorizeRoles('nurse', 'doctor', 'admin'), suggestTestOrders);
router.post('/ai/encounter-summary', authenticateToken, authorizeRoles('nurse', 'doctor', 'receptionist', 'admin'), generateEncounterSummary);
router.get('/patients/:patientId/medication-timeline', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech', 'admin', 'doctor', 'nurse'), getPatientMedicationTimeline);

// Payer Pricing routes
router.get('/pricing-rules', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech', 'admin'), getPayerPricingRules);
router.post('/pricing/calculate', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech', 'admin', 'receptionist'), calculatePrice);

// Pharmacy Revenue & Drug History routes
router.get('/pharmacy/revenue', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'admin'), getRevenueSummary);
router.get('/pharmacy/drug-history/:patient_id', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech', 'doctor', 'nurse'), getPatientDrugHistory);
router.get('/pharmacy/refills', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech', 'receptionist', 'admin'), getRefillsCalendar);
router.post('/pharmacy/refills/manual', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech', 'admin'), createManualRefill);
router.delete('/pharmacy/refills/manual/:id', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'pharmacy_tech', 'admin'), deleteManualReminder);

// Supplier routes
router.get('/suppliers', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'admin'), getSuppliers);
router.get('/suppliers/:id', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'admin'), getSupplierById);
router.get('/suppliers/:id/products', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'admin'), getSupplierProducts);
router.post('/suppliers', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'admin'), createSupplier);
router.put('/suppliers/:id', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'admin'), updateSupplier);
router.delete('/suppliers/:id', authenticateToken, authorizeRoles('pharmacy', 'pharmacist', 'admin'), deleteSupplier);

// Lab Inventory routes
router.get('/lab-inventory', authenticateToken, authorizeRoles('lab', 'admin'), getLabInventory);
router.get('/lab-inventory/categories', authenticateToken, authorizeRoles('lab', 'admin'), getLabInventoryCategories);
router.get('/lab-inventory/low-stock', authenticateToken, authorizeRoles('lab', 'admin'), getLowLabStockAlerts);
router.get('/lab-inventory/expiring', authenticateToken, authorizeRoles('lab', 'admin'), getExpiringLabSupplies);
router.get('/lab-inventory/calibration-due', authenticateToken, authorizeRoles('lab', 'admin'), getEquipmentCalibrationDue);
router.get('/lab-inventory/:id', authenticateToken, authorizeRoles('lab', 'admin'), getLabInventoryItem);
router.post('/lab-inventory', authenticateToken, authorizeRoles('lab', 'admin'), createLabInventoryItem);
router.put('/lab-inventory/:id', authenticateToken, authorizeRoles('lab', 'admin'), updateLabInventoryItem);
router.post('/lab-inventory/:id/adjust', authenticateToken, authorizeRoles('lab', 'admin'), adjustLabStock);
router.post('/lab-inventory/:id/calibrate', authenticateToken, authorizeRoles('lab', 'admin'), recordCalibration);
router.post('/lab-inventory/use', authenticateToken, authorizeRoles('lab'), useLabSupply);

// Lab Test Catalog routes
router.get('/lab/test-catalog', authenticateToken, getLabTestCatalog);
router.post('/lab/test-catalog', authenticateToken, authorizeRoles('lab', 'admin', 'receptionist', 'office_manager'), createLabTest);
router.put('/lab/test-catalog/:id', authenticateToken, authorizeRoles('lab', 'admin', 'receptionist', 'office_manager'), updateLabTest);
// Structured-result template for a specific lab order. Picks the right
// variant (FBC by sex/age, chem by sex) based on the patient on the order.
router.get('/lab/orders/:order_id/parameters', authenticateToken, authorizeRoles('lab', 'admin', 'doctor', 'nurse'), getLabOrderParameters);

// Lab Analytics routes
router.get('/lab/analytics', authenticateToken, authorizeRoles('lab', 'admin'), getLabAnalytics);
router.get('/lab/analytics/tests-per-period', authenticateToken, authorizeRoles('lab', 'admin'), getTestsPerPeriod);
router.get('/lab/analytics/tat', authenticateToken, authorizeRoles('lab', 'admin'), getTurnaroundTimeMetrics);
router.get('/lab/analytics/volume-by-type', authenticateToken, authorizeRoles('lab', 'admin'), getTestVolumeByType);
router.get('/lab/analytics/critical-stats', authenticateToken, authorizeRoles('lab', 'admin'), getCriticalResultsStats);
router.get('/lab/analytics/workload', authenticateToken, authorizeRoles('lab', 'admin'), getDailyWorkload);
router.get('/lab/analytics/export', authenticateToken, authorizeRoles('lab', 'admin'), exportAnalyticsCSV);

// Critical Result Alerts routes
router.get('/lab/critical-alerts', authenticateToken, authorizeRoles('lab', 'doctor'), getCriticalResultAlerts);
router.post('/lab/critical-alerts', authenticateToken, authorizeRoles('lab'), createCriticalResultAlert);
router.post('/lab/critical-alerts/:id/acknowledge', authenticateToken, authorizeRoles('doctor', 'admin'), acknowledgeCriticalResult);

// Patient Documents routes (with input validation)
router.get('/documents/patient/:patient_id', authenticateToken, authorizeRoles(...CLINICAL_STAFF), getPatientDocuments);
router.post('/documents',                    authenticateToken, authorizeRoles(...CLINICAL_STAFF), validateBody(uploadDocumentSchema), uploadDocument);
router.get('/documents/:id',                 authenticateToken, authorizeRoles(...CLINICAL_STAFF), getDocument);
router.delete('/documents/:id', authenticateToken, authorizeRoles('lab', 'doctor', 'admin'), deleteDocument);

// Lab QC routes
router.get('/lab/qc', authenticateToken, authorizeRoles('lab', 'admin'), getQCResults);
router.get('/lab/qc/summary', authenticateToken, authorizeRoles('lab', 'admin'), getQCSummary);
router.get('/lab/qc/levey-jennings/:test_code', authenticateToken, authorizeRoles('lab', 'admin'), getLeveyJenningsData);
router.post('/lab/qc', authenticateToken, authorizeRoles('lab'), recordQCResult);
router.delete('/lab/qc/:id', authenticateToken, authorizeRoles('lab', 'admin'), deleteQCResult);

// Real-time notification routes (SSE)
router.use('/notifications', notificationRoutes);

// Audit log routes
router.use('/audit', auditRoutes);

// Accountant routes
// Marketing — the patient contact list. Restricted to marketing and admin: it
// exposes every active patient's phone and email in bulk, and every download is
// written to the audit log.
router.get('/marketing/contacts', authenticateToken, authorizeRoles('marketing', 'admin'), getPatientContacts);
router.get('/marketing/contacts/list', authenticateToken, authorizeRoles('marketing', 'admin'), listPatientContacts);
router.get('/marketing/contacts/export', authenticateToken, authorizeRoles('marketing', 'admin'), exportPatientContacts);
// Imported marketing contacts (not patients), uploaded from Excel/CSV.
router.post('/marketing/imported-contacts/import', authenticateToken, authorizeRoles('marketing', 'admin'), importMarketingContacts);
router.get('/marketing/imported-contacts', authenticateToken, authorizeRoles('marketing', 'admin'), listMarketingContacts);
router.put('/marketing/imported-contacts/:id/opt-out', authenticateToken, authorizeRoles('marketing', 'admin'), setMarketingContactOptOut);
router.get('/marketing/imported-contacts/imports', authenticateToken, authorizeRoles('marketing', 'admin'), listMarketingContactImports);
router.post('/marketing/imported-contacts/imports/:id/remove', authenticateToken, authorizeRoles('marketing', 'admin'), removeMarketingContactImport);
// Reception and admin record the opt-out, since they're the ones a patient tells.
// Marketing bulk SMS. Admin approval is enforced in the controller (marketing
// can draft and send approved campaigns, only admins approve/reject).
router.get('/marketing/sms/status', authenticateToken, authorizeRoles('marketing', 'admin'), getSmsStatus);
router.post('/marketing/sms/preview', authenticateToken, authorizeRoles('marketing', 'admin'), previewSmsCampaign);
router.get('/marketing/sms/campaigns', authenticateToken, authorizeRoles('marketing', 'admin'), listSmsCampaigns);
router.post('/marketing/sms/campaigns', authenticateToken, authorizeRoles('marketing', 'admin'), createSmsCampaign);
router.get('/marketing/sms/campaigns/:id', authenticateToken, authorizeRoles('marketing', 'admin'), getSmsCampaign);
router.post('/marketing/sms/campaigns/:id/approve', authenticateToken, authorizeRoles('admin'), approveSmsCampaign);
router.post('/marketing/sms/campaigns/:id/reject', authenticateToken, authorizeRoles('admin'), rejectSmsCampaign);
router.post('/marketing/sms/campaigns/:id/cancel', authenticateToken, authorizeRoles('marketing', 'admin'), cancelSmsCampaign);
router.post('/marketing/sms/campaigns/:id/send-batch', authenticateToken, authorizeRoles('marketing', 'admin'), sendSmsCampaignBatch);
// Read-only reports: same roles as the campaign list.
router.get('/marketing/sms/reports/summary', authenticateToken, authorizeRoles('marketing', 'admin'), getSmsCampaignSummary);
router.get('/marketing/sms/campaigns/:id/report', authenticateToken, authorizeRoles('marketing', 'admin'), getSmsCampaignReport);
router.get('/marketing/sms/campaigns/:id/recipients/export', authenticateToken, authorizeRoles('marketing', 'admin'), exportSmsCampaignRecipients);
// Arkesel delivery reports — no login (Arkesel calls it); signed per campaign.
router.get('/sms/arkesel-callback', arkeselDeliveryCallback);
router.post('/sms/arkesel-callback', arkeselDeliveryCallback);
router.put('/patients/:id/marketing-opt-out', authenticateToken, authorizeRoles('receptionist', 'admin', 'marketing'), setMarketingOptOut);

// Automatic patient texts (reminders + "it's ready" notices). Settings are
// admin-only; the cron endpoint has no login and checks CRON_SECRET instead.
router.get('/patient-texts/settings', authenticateToken, authorizeRoles('admin'), getPatientTextSettings);
router.put('/patient-texts/settings', authenticateToken, authorizeRoles('admin'), updatePatientTextSettings);
router.get('/patient-texts/log', authenticateToken, authorizeRoles('admin'), getPatientTextLog);
router.post('/patient-texts/run-daily', authenticateToken, authorizeRoles('admin'), runPatientTextsNow);
router.get('/patient-texts/portal-invite', authenticateToken, authorizeRoles('admin'), getPortalInvitePreview);
router.post('/patient-texts/portal-invite', authenticateToken, authorizeRoles('admin'), sendPortalInvites);
router.get('/cron/daily-patient-texts', cronDailyPatientTexts);
router.put('/patients/:id/reminder-opt-out', authenticateToken, authorizeRoles('receptionist', 'admin', 'nurse', 'doctor'), setReminderOptOut);

router.use('/accountant', accountantRoutes);

// Insurance claims routes
router.use('/claims', claimsRoutes);

// Payment reminders routes
router.use('/reminders', reminderRoutes);

// QuickBooks integration routes
router.use('/quickbooks', quickbooksRoutes);

// QuickBooks data routes (for accountant dashboard)
router.use('/qb', qbDataRoutes);

// Allergy Cross-Reactivity Check
import { checkAllergyInteraction } from '../controllers/allergyCheckController';
router.post('/allergy-check', authenticateToken, authorizeRoles('doctor', 'nurse', 'pharmacy', 'pharmacist', 'pharmacy_tech'), checkAllergyInteraction);

// Drug Interaction Check routes
router.post('/drug-interactions/check', authenticateToken, authorizeRoles('doctor', 'nurse', 'pharmacy', 'pharmacist', 'pharmacy_tech'), async (req, res) => {
  try {
    const { patientId, medication } = req.body;
    const interactions = await drugInteractionService.checkInteractions(patientId, medication);
    res.json({ interactions, hasSevere: interactions.some(i => i.severity === 'severe' || i.severity === 'contraindicated') });
  } catch (error) {
    console.error('Error checking drug interactions:', error);
    res.status(500).json({ error: 'Failed to check drug interactions' });
  }
});

router.post('/drug-interactions/check-multiple', authenticateToken, authorizeRoles('doctor', 'nurse', 'pharmacy', 'pharmacist', 'pharmacy_tech'), async (req, res) => {
  try {
    const { medications } = req.body;
    const interactions = await drugInteractionService.checkMultipleInteractions(medications);
    res.json({ interactions, hasSevere: interactions.some(i => i.severity === 'severe' || i.severity === 'contraindicated') });
  } catch (error) {
    console.error('Error checking drug interactions:', error);
    res.status(500).json({ error: 'Failed to check drug interactions' });
  }
});

router.get('/drug-interactions/:drugName', authenticateToken, async (req, res) => {
  try {
    const drugName = req.params.drugName as string;
    const interactions = await drugInteractionService.getDrugInteractions(drugName);
    res.json({ interactions });
  } catch (error) {
    console.error('Error getting drug interactions:', error);
    res.status(500).json({ error: 'Failed to get drug interactions' });
  }
});

// Lab Results Evaluation routes
router.post('/lab-results/evaluate', authenticateToken, authorizeRoles('lab', 'doctor', 'nurse'), async (req, res) => {
  try {
    const { testName, results, patientGender, patientAge } = req.body;
    const parsed = await labResultsService.evaluateResults(testName, results, patientGender, patientAge);
    res.json({
      ...parsed,
      formattedResults: labResultsService.formatResultsWithStatus(parsed)
    });
  } catch (error) {
    console.error('Error evaluating lab results:', error);
    res.status(500).json({ error: 'Failed to evaluate lab results' });
  }
});

router.get('/lab-results/reference/:testName', authenticateToken, async (req, res) => {
  try {
    const testName = req.params.testName as string;
    const gender = typeof req.query.gender === 'string' ? req.query.gender : undefined;
    const age = typeof req.query.age === 'string' ? parseInt(req.query.age) : undefined;
    const range = await labResultsService.getReferenceRange(
      testName,
      gender,
      age
    );
    res.json({ range });
  } catch (error) {
    console.error('Error getting reference range:', error);
    res.status(500).json({ error: 'Failed to get reference range' });
  }
});

router.get('/lab-results/critical/:orderId', authenticateToken, authorizeRoles('lab', 'doctor'), async (req, res) => {
  try {
    const orderId = parseInt(req.params.orderId as string);
    const hasCritical = await labResultsService.checkCriticalResults(orderId);
    res.json({ hasCritical });
  } catch (error) {
    console.error('Error checking critical results:', error);
    res.status(500).json({ error: 'Failed to check critical results' });
  }
});

// Follow-up appointment routes
router.get('/follow-up/unscheduled', authenticateToken, authorizeRoles('receptionist', 'admin'), getUnscheduledFollowUps);
router.get('/follow-up/stats', authenticateToken, authorizeRoles('receptionist', 'admin'), getFollowUpStats);
router.post('/follow-up/schedule', authenticateToken, authorizeRoles('receptionist', 'admin'), scheduleFollowUp);
router.post('/follow-up/skip', authenticateToken, authorizeRoles('receptionist', 'admin'), skipFollowUp);

// Nurse follow-up call log
router.get('/nurse/call-log/queue', authenticateToken, authorizeRoles('nurse', 'admin'), getFollowUpQueue);
router.post('/nurse/call-log', authenticateToken, authorizeRoles('nurse', 'admin'), logFollowUpCall);
router.get('/nurse/call-log/history', authenticateToken, authorizeRoles('nurse', 'admin'), getCallHistory);

// Nurse follow-up task system (auto follow-ups + doctor-initiated reviews)
router.get('/nurse/follow-up-tasks', authenticateToken, authorizeRoles('nurse', 'admin'), getFollowUpTasks);
router.get('/nurse/follow-up-tasks/due', authenticateToken, authorizeRoles('nurse', 'admin'), getDueTasks);
router.post('/nurse/follow-up-tasks/complete', authenticateToken, authorizeRoles('nurse', 'admin'), completeFollowUpTask);

// Nurse QA review — which patients a doctor saw in a period, with callback numbers
import { getPatientsSeenByDoctor } from '../controllers/nurseQAController';
router.get('/nurse/qa/patients-seen', authenticateToken, authorizeRoles('nurse', 'admin'), getPatientsSeenByDoctor);

// Nurse inventory & procurement (head nurse manages procurement, all nurses see stock)
router.get('/nurse/inventory', authenticateToken, authorizeRoles('nurse', 'admin'), getNurseInventory);
router.post('/nurse/inventory', authenticateToken, authorizeRoles('nurse', 'admin'), createNurseInventoryItem);
router.put('/nurse/inventory/:id', authenticateToken, authorizeRoles('nurse', 'admin'), updateNurseInventoryItem);
router.post('/nurse/inventory/purchase', authenticateToken, authorizeRoles('nurse', 'admin'), recordNursePurchase);
router.get('/nurse/inventory/purchases', authenticateToken, authorizeRoles('nurse', 'admin'), getNursePurchases);

// Nurse requisitions — running shopping list for procurement
router.get('/nurse/requisitions', authenticateToken, authorizeRoles('nurse', 'admin'), listRequisitions);
router.post('/nurse/requisitions', authenticateToken, authorizeRoles('nurse', 'admin'), createRequisition);
router.put('/nurse/requisitions/:id', authenticateToken, authorizeRoles('nurse', 'admin'), updateRequisition);
router.delete('/nurse/requisitions/:id', authenticateToken, authorizeRoles('nurse', 'admin'), deleteRequisition);

// Manual trigger for follow-up reminders (admin only, for testing)
router.post('/follow-up/send-reminders', authenticateToken, authorizeRoles('admin'), async (req, res) => {
  try {
    const result = await processFollowUpReminders();
    res.json({ message: 'Reminder processing complete', ...result });
  } catch (error) {
    console.error('Error processing follow-up reminders:', error);
    res.status(500).json({ error: 'Failed to process reminders' });
  }
});

export default router;
