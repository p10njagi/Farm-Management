import type { Timestamp } from 'firebase/firestore';

export type ModuleId =
  | 'overview'
  | 'crops'
  | 'livestock'
  | 'inventory'
  | 'financials'
  | 'labor'
  | 'compliance'
  | 'agtech'
  | 'settings';

export type AreaUnit = 'acres' | 'hectares';
export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'KES';

export interface BaseDoc {
  id: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserProfile extends BaseDoc {
  displayName: string;
  farmName: string;
  region: string;
  areaUnit: AreaUnit;
  currency: CurrencyCode;
  sampleDataLoaded: boolean;
}

export interface UserContact extends BaseDoc {
  email: string;
  phone: string;
}

export type FieldStage =
  | 'fallow'
  | 'planting'
  | 'vegetative'
  | 'flowering'
  | 'maturing'
  | 'harvested';

export interface FieldPlot extends BaseDoc {
  name: string;
  code: string;
  acreage: number;
  soilType: string;
  crop: string;
  variety: string;
  stage: FieldStage;
  plantingDate: string;
  expectedHarvest: string;
  ndvi: number;
  moisturePct: number;
  polygonPoints: string;
  irrigationType: string;
  notes: string;
}

export type ScoutingSeverity = 'low' | 'moderate' | 'high';
export type ScoutingStatus = 'monitoring' | 'treated' | 'resolved';

export interface ScoutingLog extends BaseDoc {
  fieldId: string;
  fieldName: string;
  date: string;
  issue: string;
  severity: ScoutingSeverity;
  treatment: string;
  efficacyPct: number;
  status: ScoutingStatus;
}

export type HarvestGrade = 'Grade A' | 'Grade B' | 'Organic' | 'Feed';

export interface HarvestRecord extends BaseDoc {
  fieldId: string;
  fieldName: string;
  crop: string;
  date: string;
  weightKg: number;
  grade: HarvestGrade;
  storageLocation: string;
  lotCode: string;
}

export type CropActivityType =
  | 'tillage'
  | 'planting'
  | 'fertilization'
  | 'irrigation'
  | 'spraying'
  | 'weeding'
  | 'soil_amendment'
  | 'harvest_prep'
  | 'other';

export type CropActivityStatus = 'planned' | 'in_progress' | 'completed';

export interface CropActivity extends BaseDoc {
  fieldId: string;
  fieldName: string;
  date: string;
  activityType: CropActivityType;
  productName: string;
  applicationRate: string;
  areaCovered: number;
  quantityUsed: number;
  unit: string;
  unitCost: number;
  totalCost: number;
  operator: string;
  machineryUsed: string;
  phiDays: number;
  reiHours: number;
  status: CropActivityStatus;
  notes: string;
}

export type SoilTestStatus = 'optimal' | 'attention' | 'deficient';

export interface SoilTest extends BaseDoc {
  fieldId: string;
  fieldName: string;
  sampleDate: string;
  labName: string;
  depthCm: number;
  ph: number;
  organicMatterPct: number;
  nitrogenPpm: number;
  phosphorusPpm: number;
  potassiumPpm: number;
  cec: number;
  moisturePct: number;
  ecDsM: number;
  status: SoilTestStatus;
  recommendation: string;
  notes: string;
}

export type LivestockSpecies = 'cattle' | 'sheep' | 'poultry' | 'swine' | 'goat';
export type LivestockStatus = 'healthy' | 'monitoring' | 'quarantine' | 'dry' | 'sold';

export interface LivestockAnimal extends BaseDoc {
  tagId: string;
  name: string;
  species: LivestockSpecies;
  breed: string;
  birthDate: string;
  weightKg: number;
  pedigree: string;
  location: string;
  status: LivestockStatus;
  headCount: number;
}

export type VetRecordType = 'vaccination' | 'deworming' | 'treatment' | 'quarantine' | 'checkup';

export interface VetRecord extends BaseDoc {
  animalId: string;
  animalTag: string;
  recordType: VetRecordType;
  treatment: string;
  date: string;
  nextDueDate: string;
  vetName: string;
  notes: string;
}

export type BreedingEventType =
  | 'heat'
  | 'insemination'
  | 'confirmed_pregnant'
  | 'calving'
  | 'farrowing';
export type BreedingStatus = 'scheduled' | 'monitoring' | 'completed';

export interface BreedingLog extends BaseDoc {
  animalId: string;
  animalTag: string;
  eventType: BreedingEventType;
  eventDate: string;
  sire: string;
  expectedDueDate: string;
  status: BreedingStatus;
  notes: string;
}

export type ProductionCategory =
  | 'milk'
  | 'eggs'
  | 'weight_gain'
  | 'beef_meat'
  | 'wool'
  | 'manure'
  | 'hides'
  | 'offspring'
  | 'other';

export type ProductionSession = 'morning' | 'midday' | 'evening' | 'full_day' | 'periodic';

export interface ProductionLog extends BaseDoc {
  category: ProductionCategory;
  date: string;
  quantity: number;
  unit: string;
  animalGroup: string;
  animalId?: string;
  animalTag?: string;
  cycleLabel?: string;
  session?: ProductionSession;
  unitPrice?: number;
  totalValue?: number;
  notes: string;
}

export type AnimalSaleType =
  | 'live_weight'
  | 'carcass_meat'
  | 'breeding_stock'
  | 'cull'
  | 'offspring';

export type AnimalSalePaymentStatus = 'paid' | 'pending' | 'overdue';

export interface AnimalSale extends BaseDoc {
  animalId: string;
  animalTag: string;
  animalName: string;
  species: LivestockSpecies;
  saleDate: string;
  saleType: AnimalSaleType;
  headSold: number;
  liveWeightKg: number;
  carcassWeightKg: number;
  dressingPct: number;
  pricePerKg: number;
  totalAmount: number;
  buyer: string;
  paymentStatus: AnimalSalePaymentStatus;
  postedToLedger: boolean;
  notes: string;
}

export type DailyOperationType =
  | 'ration_feeding'
  | 'milking'
  | 'water_intake'
  | 'weight_bcs'
  | 'grazing_rotation'
  | 'cleaning_bedding'
  | 'health_check'
  | 'supplement';

export type DailySession = 'morning' | 'midday' | 'evening' | 'full_day';

export interface DailyAnimalLog extends BaseDoc {
  animalId: string;
  animalTag: string;
  date: string;
  operationType: DailyOperationType;
  session: DailySession;
  itemName: string;
  quantity: number;
  unit: string;
  unitCost: number;
  operator: string;
  notes: string;
}

export type InventoryCategory = 'seed' | 'fertilizer' | 'pesticide' | 'feed' | 'fuel';

export interface InventoryItem extends BaseDoc {
  name: string;
  category: InventoryCategory;
  quantity: number;
  unit: string;
  reorderPoint: number;
  unitCost: number;
  supplier: string;
  expirationDate: string;
}

export type InventoryMovementType = 'deduction' | 'restock' | 'reversal' | 'adjustment';
export type InventoryMovementSource = 'livestock' | 'crops' | 'machinery' | 'inventory';

export interface InventoryMovement extends BaseDoc {
  inventoryItemId: string;
  itemName: string;
  unit: string;
  movementType: InventoryMovementType;
  deltaQty: number;
  balanceAfter: number;
  unitCost: number;
  totalCost: number;
  sourceModule: InventoryMovementSource;
  sourceId: string;
  sourceLabel: string;
  date: string;
  notes: string;
}

export type MachineryType = 'tractor' | 'harvester' | 'sprayer' | 'planter' | 'utility';
export type MachineryStatus = 'operational' | 'maintenance' | 'parked';

export interface MachineryAsset extends BaseDoc {
  name: string;
  type: MachineryType;
  model: string;
  status: MachineryStatus;
  operatingHours: number;
  fuelLitersPerHr: number;
  lastServiceDate: string;
  nextServiceHours: number;
  purchaseValue: number;
  currentValue: number;
}

export type StorageType = 'silo' | 'cold_storage' | 'warehouse';
export type HealthStatus = 'nominal' | 'warning' | 'alert';

export interface StorageUnit extends BaseDoc {
  name: string;
  type: StorageType;
  capacity: number;
  currentLevel: number;
  unit: string;
  temperatureC: number;
  targetTempC: number;
  contents: string;
  expiryDate: string;
  status: HealthStatus;
}

export type TransactionType = 'income' | 'expense';
export type TransactionStatus = 'pending' | 'paid' | 'overdue';
export type LinkedModule =
  | 'crops'
  | 'livestock'
  | 'inventory'
  | 'machinery'
  | 'labor'
  | 'general';

export interface FinancialTransaction extends BaseDoc {
  type: TransactionType;
  category: string;
  description: string;
  amount: number;
  date: string;
  counterparty: string;
  status: TransactionStatus;
  linkedModule: LinkedModule;
}

export interface BudgetItem extends BaseDoc {
  period: string;
  module: LinkedModule;
  category: string;
  budgetType: TransactionType;
  plannedAmount: number;
  notes: string;
}

export type TaskModule = 'crops' | 'livestock' | 'inventory' | 'machinery' | 'compliance';
export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskStatus = 'planned' | 'in_progress' | 'completed';

export interface WorkOrderTask extends BaseDoc {
  title: string;
  module: TaskModule;
  targetRef: string;
  assignee: string;
  priority: TaskPriority;
  dueDate: string;
  status: TaskStatus;
  estimatedHours: number;
  notes: string;
}

export interface LaborLog extends BaseDoc {
  workerName: string;
  role: string;
  date: string;
  hoursWorked: number;
  hourlyRate: number;
  pieceCount: number;
  pieceRate: number;
  unitLabel: string;
  totalPay: number;
  taskTitle: string;
}

export type WorkerDepartment = 'crops' | 'livestock' | 'inventory' | 'machinery' | 'compliance' | 'admin';
export type EmploymentType = 'full_time' | 'part_time' | 'seasonal' | 'contractor';
export type WorkerStatus = 'active' | 'on_leave' | 'inactive';
export type PayFrequency = 'weekly' | 'biweekly' | 'monthly';
export type PaymentMethod = 'bank_transfer' | 'mobile_money' | 'cash' | 'check';

export interface WorkerProfile extends BaseDoc {
  employeeCode: string;
  fullName: string;
  role: string;
  department: WorkerDepartment;
  employmentType: EmploymentType;
  status: WorkerStatus;
  hireDate: string;
  payFrequency: PayFrequency;
  hourlyRate: number;
  baseSalary: number;
  pieceRateDefault: number;
  overtimeMultiplier: number;
  annualLeaveEntitlement: number;
  sickLeaveEntitlement: number;
  paymentMethod: PaymentMethod;
  paymentAccountRef: string;
  phone: string;
  emergencyContact: string;
  certifications: string;
  notes: string;
}

export type LeaveType =
  | 'annual'
  | 'sick'
  | 'maternity_paternity'
  | 'compassionate'
  | 'unpaid'
  | 'public_holiday';
export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface LeaveRequest extends BaseDoc {
  workerId: string;
  workerName: string;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  daysCount: number;
  paidLeave: boolean;
  reason: string;
  status: LeaveStatus;
  approvedBy: string;
  notes: string;
}

export type PayrollStatus = 'draft' | 'approved' | 'paid';

export interface PayrollRun extends BaseDoc {
  runCode: string;
  periodStart: string;
  periodEnd: string;
  payDate: string;
  workerId: string;
  workerName: string;
  department: WorkerDepartment;
  regularHours: number;
  overtimeHours: number;
  pieceUnits: number;
  basePay: number;
  hourlyPay: number;
  overtimePay: number;
  piecePay: number;
  paidLeavePay: number;
  bonus: number;
  grossPay: number;
  taxDeduction: number;
  socialSecurityDeduction: number;
  advanceDeduction: number;
  otherDeduction: number;
  netPay: number;
  paymentMethod: PaymentMethod;
  paymentRef: string;
  status: PayrollStatus;
  postedToLedger: boolean;
  notes: string;
}

export type TraceGrade = 'Grade A' | 'Grade B' | 'Organic' | 'Fair Trade';
export type TraceStatus = 'packed' | 'verified' | 'shipped';

export interface TraceabilityLot extends BaseDoc {
  lotCode: string;
  crop: string;
  fieldName: string;
  harvestDate: string;
  weightKg: number;
  grade: TraceGrade;
  treatmentSummary: string;
  buyer: string;
  status: TraceStatus;
}

export type ComplianceStandard = 'GlobalG.A.P.' | 'Organic' | 'Fair Trade' | 'ESG Water';
export type ComplianceStatus = 'pending' | 'in_review' | 'certified';

export interface ComplianceLog extends BaseDoc {
  standard: ComplianceStandard;
  requirement: string;
  category: string;
  dueDate: string;
  auditor: string;
  status: ComplianceStatus;
  evidenceNote: string;
}

export type SensorType =
  | 'soil_moisture'
  | 'weather'
  | 'silo_level'
  | 'cold_temp'
  | 'telematics';

export interface SensorNode extends BaseDoc {
  name: string;
  type: SensorType;
  location: string;
  metricLabel: string;
  value: number;
  unit: string;
  thresholdLow: number;
  thresholdHigh: number;
  batteryPct: number;
  lastReadingAt: string;
  status: HealthStatus;
}

export type MemberDepartment =
  | 'all'
  | 'crops'
  | 'livestock'
  | 'inventory'
  | 'machinery'
  | 'compliance'
  | 'admin';

export type MemberStatus = 'active' | 'invited' | 'suspended';

export interface WorkspaceRole extends BaseDoc {
  name: string;
  code: string;
  description: string;
  isSystem: boolean;
  allowedPages: ModuleId[];
  createPages: ModuleId[];
  editPages: ModuleId[];
  deletePages: ModuleId[];
  canApprove: boolean;
  canExport: boolean;
  canManageUsers: boolean;
  canViewAudit: boolean;
}

export interface WorkspaceMember extends BaseDoc {
  memberUid: string;
  displayName: string;
  email: string;
  roleId: string;
  roleName: string;
  department: MemberDepartment;
  status: MemberStatus;
  notes: string;
  lastActiveAt: string;
}

export type AuditAction =
  | 'create'
  | 'update'
  | 'delete'
  | 'approve'
  | 'reject'
  | 'post_ledger'
  | 'stock_sync'
  | 'role_change'
  | 'member_change'
  | 'settings_update'
  | 'seed_data'
  | 'export'
  | 'sign_in'
  | 'access_denied';

export type AuditModule = ModuleId | 'auth';
export type AuditSeverity = 'info' | 'warning' | 'critical';

export interface AuditLog extends BaseDoc {
  actorUid: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
  action: AuditAction;
  module: AuditModule;
  entityType: string;
  entityId: string;
  summary: string;
  severity: AuditSeverity;
  date: string;
  time: string;
}

export interface FarmDataBundle {
  profile: UserProfile | null;
  contact: UserContact | null;
  fields: FieldPlot[];
  scoutingLogs: ScoutingLog[];
  harvestRecords: HarvestRecord[];
  cropActivities: CropActivity[];
  soilTests: SoilTest[];
  livestock: LivestockAnimal[];
  vetRecords: VetRecord[];
  breedingLogs: BreedingLog[];
  productionLogs: ProductionLog[];
  animalSales: AnimalSale[];
  dailyAnimalLogs: DailyAnimalLog[];
  inventoryItems: InventoryItem[];
  inventoryMovements: InventoryMovement[];
  machinery: MachineryAsset[];
  storageUnits: StorageUnit[];
  transactions: FinancialTransaction[];
  budgets: BudgetItem[];
  tasks: WorkOrderTask[];
  laborLogs: LaborLog[];
  workers: WorkerProfile[];
  leaveRequests: LeaveRequest[];
  payrollRuns: PayrollRun[];
  traceabilityLots: TraceabilityLot[];
  complianceLogs: ComplianceLog[];
  sensors: SensorNode[];
  workspaceRoles: WorkspaceRole[];
  workspaceMembers: WorkspaceMember[];
  auditLogs: AuditLog[];
}

export const DATE_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function makeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12);
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${cleanPrefix}_${ts}_${rand}`;
}

export function clampStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export function clampNum(val: number, minVal: number, maxVal: number): number {
  if (!Number.isFinite(val)) return minVal;
  return Math.min(maxVal, Math.max(minVal, val));
}

export function safeDate(val: string): string {
  const trimmed = val.trim();
  return DATE_PATTERN.test(trimmed) ? trimmed : '';
}

export function formatCurrency(amount: number, currency: CurrencyCode = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

export function formatArea(acres: number, unit: AreaUnit = 'acres'): string {
  if (unit === 'hectares') {
    return `${(acres * 0.404686).toFixed(1)} ha`;
  }
  return `${acres.toFixed(1)} ac`;
}
