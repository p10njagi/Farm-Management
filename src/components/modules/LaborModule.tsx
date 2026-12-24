import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Database,
  Download,
  FileText,
  Pencil,
  Plus,
  Printer,
  Search,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import { exportToCsv } from '../../lib/csv';
import {
  DeleteButton,
  EmptyState,
  FieldLabel,
  MetricBlock,
  Modal,
  Panel,
  StatusText,
  SubTabBar,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
} from '../ui/Primitives';
import {
  clampNum,
  clampStr,
  formatCurrency,
  makeId,
  safeDate,
  todayIso,
  type EmploymentType,
  type FarmDataBundle,
  type LaborLog,
  type LeaveRequest,
  type LeaveStatus,
  type LeaveType,
  type PaymentMethod,
  type PayFrequency,
  type PayrollRun,
  type PayrollStatus,
  type TaskModule,
  type TaskPriority,
  type TaskStatus,
  type WorkOrderTask,
  type WorkerDepartment,
  type WorkerProfile,
  type WorkerStatus,
} from '../../types/farm';

type LaborTab = 'overview' | 'tasks' | 'roster' | 'attendance' | 'leave' | 'payroll' | 'guide';

const DEPT_LABELS: Record<WorkerDepartment, string> = {
  crops: 'Crops & Fields',
  livestock: 'Livestock & Dairy',
  inventory: 'Inventory & Storage',
  machinery: 'Machinery & Fleet',
  compliance: 'QA & Compliance',
  admin: 'Admin & Management',
};

const LEAVE_LABELS: Record<LeaveType, string> = {
  annual: 'Annual Leave',
  sick: 'Sick Leave',
  maternity_paternity: 'Parental Leave',
  compassionate: 'Compassionate',
  unpaid: 'Unpaid Leave',
  public_holiday: 'Public Holiday',
};

const PAY_METHOD_LABELS: Record<PaymentMethod, string> = {
  bank_transfer: 'Bank Transfer',
  mobile_money: 'Mobile Money',
  cash: 'Cash',
  check: 'Check',
};

const EMP_TYPE_LABELS: Record<EmploymentType, string> = {
  full_time: 'Full-Time',
  part_time: 'Part-Time',
  seasonal: 'Seasonal',
  contractor: 'Contractor',
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function calcDaysInclusive(start: string, end: string): number {
  if (!start || !end) return 1;
  const s = new Date(`${start}T00:00:00`);
  const e = new Date(`${end}T00:00:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return 1;
  return Math.max(1, Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1);
}

interface Props {
  data: FarmDataBundle;
  seeding: boolean;
  onLoadSampleLabor: () => Promise<void>;
  createItem: (
    col: 'tasks' | 'laborLogs' | 'workers' | 'leaveRequests' | 'payrollRuns',
    id: string,
    payload: never
  ) => Promise<boolean | undefined>;
  updateItem: (
    col: 'tasks' | 'laborLogs' | 'workers' | 'leaveRequests' | 'payrollRuns',
    id: string,
    patch: never
  ) => Promise<boolean | undefined>;
  deleteItem: (
    col: 'tasks' | 'laborLogs' | 'workers' | 'leaveRequests' | 'payrollRuns',
    id: string
  ) => Promise<boolean | undefined>;
  postPayrollToLedger: (run: PayrollRun, paymentRefOverride?: string) => Promise<boolean | undefined>;
}

export function LaborModule({
  data,
  seeding,
  onLoadSampleLabor,
  createItem,
  updateItem,
  deleteItem,
  postPayrollToLedger,
}: Props) {
  const currency = data.profile?.currency || 'USD';
  const farmName = data.profile?.farmName || 'Fieldledger Farm';
  const today = todayIso();

  const [tab, setTab] = useState<LaborTab>('overview');

  // Shared filters
  const [taskSearch, setTaskSearch] = useState('');
  const [taskStatusFilter, setTaskStatusFilter] = useState<'all' | TaskStatus>('all');
  const [taskModFilter, setTaskModFilter] = useState<'all' | TaskModule>('all');

  const [rosterSearch, setRosterSearch] = useState('');
  const [rosterDeptFilter, setRosterDeptFilter] = useState<'all' | WorkerDepartment>('all');
  const [rosterStatusFilter, setRosterStatusFilter] = useState<'all' | WorkerStatus>('all');

  const [attSearch, setAttSearch] = useState('');
  const [leaveFilter, setLeaveFilter] = useState<'all' | LeaveStatus>('all');
  const [payrollFilter, setPayrollFilter] = useState<'all' | PayrollStatus>('all');

  // Task Modal
  const [taskOpen, setTaskOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<WorkOrderTask | null>(null);
  const [tTitle, setTTitle] = useState('');
  const [tMod, setTMod] = useState<TaskModule>('crops');
  const [tRef, setTRef] = useState('');
  const [tAssignee, setTAssignee] = useState('');
  const [tPriority, setTPriority] = useState<TaskPriority>('medium');
  const [tDue, setTDue] = useState(today);
  const [tHours, setTHours] = useState('2');
  const [tNotes, setTNotes] = useState('');

  // Labor Log Modal
  const [lbrOpen, setLbrOpen] = useState(false);
  const [editingLog, setEditingLog] = useState<LaborLog | null>(null);
  const [wSelectedId, setWSelectedId] = useState('');
  const [wName, setWName] = useState('');
  const [wRole, setWRole] = useState('Field Operator');
  const [wDate, setWDate] = useState(today);
  const [wHours, setWHours] = useState('8');
  const [wRate, setWRate] = useState('22');
  const [wPieces, setWPieces] = useState('0');
  const [wPieceRate, setWPieceRate] = useState('0');
  const [wUnit, setWUnit] = useState('kg');
  const [wTask, setWTask] = useState('');

  // Worker HR Modal
  const [workerOpen, setWorkerOpen] = useState(false);
  const [editingWorker, setEditingWorker] = useState<WorkerProfile | null>(null);
  const [viewingWorker, setViewingWorker] = useState<WorkerProfile | null>(null);
  const [wkCode, setWkCode] = useState('');
  const [wkName, setWkName] = useState('');
  const [wkRole, setWkRole] = useState('');
  const [wkDept, setWkDept] = useState<WorkerDepartment>('crops');
  const [wkEmpType, setWkEmpType] = useState<EmploymentType>('full_time');
  const [wkStatus, setWkStatus] = useState<WorkerStatus>('active');
  const [wkHireDate, setWkHireDate] = useState(today);
  const [wkPayFreq, setWkPayFreq] = useState<PayFrequency>('monthly');
  const [wkHourly, setWkHourly] = useState('20');
  const [wkSalary, setWkSalary] = useState('0');
  const [wkPieceDef, setWkPieceDef] = useState('0');
  const [wkOtMult, setWkOtMult] = useState('1.5');
  const [wkAnnEnt, setWkAnnEnt] = useState('21');
  const [wkSickEnt, setWkSickEnt] = useState('10');
  const [wkPayMethod, setWkPayMethod] = useState<PaymentMethod>('bank_transfer');
  const [wkAcctRef, setWkAcctRef] = useState('');
  const [wkPhone, setWkPhone] = useState('');
  const [wkEmergency, setWkEmergency] = useState('');
  const [wkCerts, setWkCerts] = useState('');
  const [wkNotes, setWkNotes] = useState('');

  // Leave Request Modal
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [lvWorkerId, setLvWorkerId] = useState('');
  const [lvType, setLvType] = useState<LeaveType>('annual');
  const [lvStart, setLvStart] = useState(today);
  const [lvEnd, setLvEnd] = useState(today);
  const [lvDays, setLvDays] = useState('1');
  const [lvPaid, setLvPaid] = useState(true);
  const [lvReason, setLvReason] = useState('');
  const [lvNotes, setLvNotes] = useState('');

  // Payroll Run Modal
  const [payOpen, setPayOpen] = useState(false);
  const [editingRun, setEditingRun] = useState<PayrollRun | null>(null);
  const [previewRun, setPreviewRun] = useState<PayrollRun | null>(null);
  const [postingRunId, setPostingRunId] = useState<string | null>(null);
  const [prRunCode, setPrRunCode] = useState(`PAY-${today.slice(0, 7)}`);
  const [prStart, setPrStart] = useState(`${today.slice(0, 7)}-01`);
  const [prEnd, setPrEnd] = useState(today);
  const [prPayDate, setPrPayDate] = useState(today);
  const [prWorkerId, setPrWorkerId] = useState('');
  const [prRegHrs, setPrRegHrs] = useState('0');
  const [prOtHrs, setPrOtHrs] = useState('0');
  const [prPieceUnits, setPrPieceUnits] = useState('0');
  const [prBasePay, setPrBasePay] = useState('0');
  const [prHourlyPay, setPrHourlyPay] = useState('0');
  const [prOtPay, setPrOtPay] = useState('0');
  const [prPiecePay, setPrPiecePay] = useState('0');
  const [prLeavePay, setPrLeavePay] = useState('0');
  const [prBonus, setPrBonus] = useState('0');
  const [prTax, setPrTax] = useState('0');
  const [prSS, setPrSS] = useState('0');
  const [prAdvance, setPrAdvance] = useState('0');
  const [prOtherDed, setPrOtherDed] = useState('0');
  const [prMethod, setPrMethod] = useState<PaymentMethod>('bank_transfer');
  const [prRef, setPrRef] = useState('');
  const [prNotes, setPrNotes] = useState('');

  // Derived leave balances per worker
  const leaveBalances = useMemo(() => {
    const map = new Map<
      string,
      { annualUsed: number; sickUsed: number; otherUsed: number; pendingDays: number }
    >();
    for (const w of data.workers) {
      map.set(w.id, { annualUsed: 0, sickUsed: 0, otherUsed: 0, pendingDays: 0 });
    }
    for (const l of data.leaveRequests) {
      const cur = map.get(l.workerId) || {
        annualUsed: 0,
        sickUsed: 0,
        otherUsed: 0,
        pendingDays: 0,
      };
      if (l.status === 'approved') {
        if (l.leaveType === 'annual') cur.annualUsed += l.daysCount;
        else if (l.leaveType === 'sick') cur.sickUsed += l.daysCount;
        else cur.otherUsed += l.daysCount;
      } else if (l.status === 'pending') {
        cur.pendingDays += l.daysCount;
      }
      map.set(l.workerId, cur);
    }
    return map;
  }, [data.workers, data.leaveRequests]);

  // Approved leave windows mapped by workerName (lowercase) for scheduling conflict alerts
  const approvedLeavesByName = useMemo(() => {
    const map = new Map<string, LeaveRequest[]>();
    for (const l of data.leaveRequests) {
      if (l.status !== 'approved') continue;
      const k = l.workerName.trim().toLowerCase();
      const arr = map.get(k) || [];
      arr.push(l);
      map.set(k, arr);
    }
    return map;
  }, [data.leaveRequests]);

  // Summary metrics
  const metrics = useMemo(() => {
    const activeWorkers = data.workers.filter((w) => w.status === 'active').length;
    const onLeaveWorkers = data.workers.filter((w) => w.status === 'on_leave').length;
    const openTasks = data.tasks.filter((t) => t.status !== 'completed');
    const highPriorityOpen = openTasks.filter((t) => t.priority === 'high').length;
    const completedTasks = data.tasks.filter((t) => t.status === 'completed').length;
    const openEstHours = round2(openTasks.reduce((s, t) => s + t.estimatedHours, 0));

    const totalHoursLogged = round2(data.laborLogs.reduce((s, l) => s + l.hoursWorked, 0));
    const totalLogWages = round2(data.laborLogs.reduce((s, l) => s + l.totalPay, 0));

    const pendingLeaves = data.leaveRequests.filter((l) => l.status === 'pending').length;
    const approvedLeaveDays = round2(
      data.leaveRequests
        .filter((l) => l.status === 'approved')
        .reduce((s, l) => s + l.daysCount, 0)
    );

    const draftPay = round2(
      data.payrollRuns.filter((p) => p.status === 'draft').reduce((s, p) => s + p.netPay, 0)
    );
    const approvedPay = round2(
      data.payrollRuns.filter((p) => p.status === 'approved').reduce((s, p) => s + p.netPay, 0)
    );
    const paidGross = round2(
      data.payrollRuns.filter((p) => p.status === 'paid').reduce((s, p) => s + p.grossPay, 0)
    );
    const paidNet = round2(
      data.payrollRuns.filter((p) => p.status === 'paid').reduce((s, p) => s + p.netPay, 0)
    );
    const statutoryWithheld = round2(
      data.payrollRuns.reduce((s, p) => s + p.taxDeduction + p.socialSecurityDeduction, 0)
    );
    const unpostedCount = data.payrollRuns.filter((p) => !p.postedToLedger).length;

    const deptCostMap = new Map<string, number>();
    for (const p of data.payrollRuns) {
      const label = DEPT_LABELS[p.department].split(' & ')[0];
      deptCostMap.set(label, round2((deptCostMap.get(label) || 0) + p.grossPay));
    }
    const deptChart = [...deptCostMap.entries()].map(([name, amount]) => ({ name, amount }));

    return {
      activeWorkers,
      onLeaveWorkers,
      openTasksCount: openTasks.length,
      highPriorityOpen,
      completedTasks,
      openEstHours,
      totalHoursLogged,
      totalLogWages,
      pendingLeaves,
      approvedLeaveDays,
      draftPay,
      approvedPay,
      payrollLiability: round2(draftPay + approvedPay),
      paidGross,
      paidNet,
      statutoryWithheld,
      unpostedCount,
      deptChart,
    };
  }, [data.workers, data.tasks, data.laborLogs, data.leaveRequests, data.payrollRuns]);

  // Filtered lists
  const filteredTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    return data.tasks
      .filter((t) => {
        if (taskStatusFilter !== 'all' && t.status !== taskStatusFilter) return false;
        if (taskModFilter !== 'all' && t.module !== taskModFilter) return false;
        if (q && !`${t.title} ${t.assignee} ${t.targetRef} ${t.notes}`.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
  }, [data.tasks, taskSearch, taskStatusFilter, taskModFilter]);

  const filteredWorkers = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    return data.workers
      .filter((w) => {
        if (rosterDeptFilter !== 'all' && w.department !== rosterDeptFilter) return false;
        if (rosterStatusFilter !== 'all' && w.status !== rosterStatusFilter) return false;
        if (
          q &&
          !`${w.employeeCode} ${w.fullName} ${w.role} ${w.certifications}`.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.employeeCode.localeCompare(b.employeeCode));
  }, [data.workers, rosterSearch, rosterDeptFilter, rosterStatusFilter]);

  const filteredAttendance = useMemo(() => {
    const q = attSearch.trim().toLowerCase();
    return data.laborLogs
      .filter((l) =>
        q ? `${l.workerName} ${l.role} ${l.taskTitle} ${l.date}`.toLowerCase().includes(q) : true
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [data.laborLogs, attSearch]);

  const filteredLeave = useMemo(() => {
    return data.leaveRequests
      .filter((l) => (leaveFilter === 'all' ? true : l.status === leaveFilter))
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
  }, [data.leaveRequests, leaveFilter]);

  const filteredPayroll = useMemo(() => {
    return data.payrollRuns
      .filter((p) => (payrollFilter === 'all' ? true : p.status === payrollFilter))
      .sort((a, b) => b.payDate.localeCompare(a.payDate) || a.workerName.localeCompare(b.workerName));
  }, [data.payrollRuns, payrollFilter]);

  // Live computed pay inside modals
  const computedLogPay = useMemo(() => {
    return round2(
      (Number(wHours) || 0) * (Number(wRate) || 0) +
        (Number(wPieces) || 0) * (Number(wPieceRate) || 0)
    );
  }, [wHours, wRate, wPieces, wPieceRate]);

  const payrollCalc = useMemo(() => {
    const gross = round2(
      (Number(prBasePay) || 0) +
        (Number(prHourlyPay) || 0) +
        (Number(prOtPay) || 0) +
        (Number(prPiecePay) || 0) +
        (Number(prLeavePay) || 0) +
        (Number(prBonus) || 0)
    );
    const totalDed = round2(
      (Number(prTax) || 0) +
        (Number(prSS) || 0) +
        (Number(prAdvance) || 0) +
        (Number(prOtherDed) || 0)
    );
    return { gross, totalDed, net: round2(Math.max(0, gross - totalDed)) };
  }, [prBasePay, prHourlyPay, prOtPay, prPiecePay, prLeavePay, prBonus, prTax, prSS, prAdvance, prOtherDed]);

  const selectedLeaveWorker = data.workers.find((w) => w.id === lvWorkerId);
  const selectedLeaveBal = lvWorkerId ? leaveBalances.get(lvWorkerId) : undefined;
  const leaveOverlapTaskConflict = (assignee: string, dueDate: string): LeaveRequest | null => {
    if (!assignee || !dueDate) return null;
    const list = approvedLeavesByName.get(assignee.trim().toLowerCase());
    if (!list) return null;
    return list.find((l) => dueDate >= l.startDate && dueDate <= l.endDate) || null;
  };

  // --- Handlers: Tasks ---
  const openNewTask = () => {
    setEditingTask(null);
    setTTitle('');
    setTMod('crops');
    setTRef('');
    setTAssignee(data.workers.find((w) => w.status === 'active')?.fullName || '');
    setTPriority('medium');
    setTDue(today);
    setTHours('2');
    setTNotes('');
    setTaskOpen(true);
  };

  const openEditTask = (tk: WorkOrderTask) => {
    setEditingTask(tk);
    setTTitle(tk.title);
    setTMod(tk.module);
    setTRef(tk.targetRef);
    setTAssignee(tk.assignee);
    setTPriority(tk.priority);
    setTDue(tk.dueDate);
    setTHours(String(tk.estimatedHours));
    setTNotes(tk.notes);
    setTaskOpen(true);
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingTask) {
      const ok = await updateItem('tasks', editingTask.id, {
        title: clampStr(tTitle, 140),
        assignee: clampStr(tAssignee, 80),
        priority: tPriority,
        dueDate: safeDate(tDue),
        estimatedHours: clampNum(Number(tHours), 0, 1000),
        notes: clampStr(tNotes, 300),
      } as never);
      if (ok) setTaskOpen(false);
    } else {
      const ok = await createItem('tasks', makeId('tsk'), {
        title: clampStr(tTitle, 140),
        module: tMod,
        targetRef: clampStr(tRef, 80),
        assignee: clampStr(tAssignee, 80),
        priority: tPriority,
        dueDate: safeDate(tDue),
        status: 'planned' as TaskStatus,
        estimatedHours: clampNum(Number(tHours), 0, 1000),
        notes: clampStr(tNotes, 300),
      } as never);
      if (ok) setTaskOpen(false);
    }
  };

  // --- Handlers: Attendance / Labor Logs ---
  const openNewLaborLog = (presetTask?: WorkOrderTask) => {
    setEditingLog(null);
    const matched = presetTask
      ? data.workers.find((w) => w.fullName.toLowerCase() === presetTask.assignee.toLowerCase())
      : undefined;
    setWSelectedId(matched?.id || '');
    setWName(presetTask?.assignee || matched?.fullName || '');
    setWRole(matched?.role || 'Field Operator');
    setWDate(today);
    setWHours(presetTask ? String(presetTask.estimatedHours || 8) : '8');
    setWRate(String(matched?.hourlyRate || 22));
    setWPieces('0');
    setWPieceRate(String(matched?.pieceRateDefault || 0));
    setWUnit('kg');
    setWTask(presetTask?.title || '');
    setLbrOpen(true);
  };

  const openEditLaborLog = (l: LaborLog) => {
    setEditingLog(l);
    setWSelectedId('');
    setWName(l.workerName);
    setWRole(l.role);
    setWDate(l.date);
    setWHours(String(l.hoursWorked));
    setWRate(String(l.hourlyRate));
    setWPieces(String(l.pieceCount));
    setWPieceRate(String(l.pieceRate));
    setWUnit(l.unitLabel);
    setWTask(l.taskTitle);
    setLbrOpen(true);
  };

  const handleSelectLogWorker = (id: string) => {
    setWSelectedId(id);
    const wk = data.workers.find((w) => w.id === id);
    if (wk) {
      setWName(wk.fullName);
      setWRole(wk.role);
      setWRate(String(wk.hourlyRate));
      setWPieceRate(String(wk.pieceRateDefault));
    }
  };

  const handleSaveLaborLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingLog) {
      const ok = await updateItem('laborLogs', editingLog.id, {
        hoursWorked: clampNum(Number(wHours), 0, 240),
        hourlyRate: clampNum(Number(wRate), 0, 1000),
        pieceCount: clampNum(Number(wPieces), 0, 1000000),
        pieceRate: clampNum(Number(wPieceRate), 0, 1000),
        totalPay: clampNum(computedLogPay, 0, 1000000),
      } as never);
      if (ok) setLbrOpen(false);
    } else {
      const ok = await createItem('laborLogs', makeId('lbr'), {
        workerName: clampStr(wName, 80),
        role: clampStr(wRole, 60),
        date: safeDate(wDate),
        hoursWorked: clampNum(Number(wHours), 0, 240),
        hourlyRate: clampNum(Number(wRate), 0, 1000),
        pieceCount: clampNum(Number(wPieces), 0, 1000000),
        pieceRate: clampNum(Number(wPieceRate), 0, 1000),
        unitLabel: clampStr(wUnit, 24),
        totalPay: clampNum(computedLogPay, 0, 1000000),
        taskTitle: clampStr(wTask, 120),
      } as never);
      if (ok) setLbrOpen(false);
    }
  };

  // --- Handlers: Workers HR ---
  const openNewWorker = () => {
    setEditingWorker(null);
    const nextNum = String(data.workers.length + 1).padStart(3, '0');
    setWkCode(`EMP-${nextNum}`);
    setWkName('');
    setWkRole('');
    setWkDept('crops');
    setWkEmpType('full_time');
    setWkStatus('active');
    setWkHireDate(today);
    setWkPayFreq('monthly');
    setWkHourly('20');
    setWkSalary('0');
    setWkPieceDef('0');
    setWkOtMult('1.5');
    setWkAnnEnt('21');
    setWkSickEnt('10');
    setWkPayMethod('bank_transfer');
    setWkAcctRef('');
    setWkPhone('');
    setWkEmergency('');
    setWkCerts('');
    setWkNotes('');
    setWorkerOpen(true);
  };

  const openEditWorker = (w: WorkerProfile) => {
    setEditingWorker(w);
    setWkCode(w.employeeCode);
    setWkName(w.fullName);
    setWkRole(w.role);
    setWkDept(w.department);
    setWkEmpType(w.employmentType);
    setWkStatus(w.status);
    setWkHireDate(w.hireDate);
    setWkPayFreq(w.payFrequency);
    setWkHourly(String(w.hourlyRate));
    setWkSalary(String(w.baseSalary));
    setWkPieceDef(String(w.pieceRateDefault));
    setWkOtMult(String(w.overtimeMultiplier));
    setWkAnnEnt(String(w.annualLeaveEntitlement));
    setWkSickEnt(String(w.sickLeaveEntitlement));
    setWkPayMethod(w.paymentMethod);
    setWkAcctRef(w.paymentAccountRef);
    setWkPhone(w.phone);
    setWkEmergency(w.emergencyContact);
    setWkCerts(w.certifications);
    setWkNotes(w.notes);
    setWorkerOpen(true);
  };

  const handleSaveWorker = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      employeeCode: clampStr(wkCode, 24),
      fullName: clampStr(wkName, 80),
      role: clampStr(wkRole, 60),
      department: wkDept,
      employmentType: wkEmpType,
      status: wkStatus,
      hireDate: safeDate(wkHireDate),
      payFrequency: wkPayFreq,
      hourlyRate: clampNum(Number(wkHourly), 0, 5000),
      baseSalary: clampNum(Number(wkSalary), 0, 1000000),
      pieceRateDefault: clampNum(Number(wkPieceDef), 0, 5000),
      overtimeMultiplier: clampNum(Number(wkOtMult), 1, 4),
      annualLeaveEntitlement: clampNum(Number(wkAnnEnt), 0, 120),
      sickLeaveEntitlement: clampNum(Number(wkSickEnt), 0, 120),
      paymentMethod: wkPayMethod,
      paymentAccountRef: clampStr(wkAcctRef, 60),
      phone: clampStr(wkPhone, 40),
      emergencyContact: clampStr(wkEmergency, 100),
      certifications: clampStr(wkCerts, 180),
      notes: clampStr(wkNotes, 300),
    };
    const ok = editingWorker
      ? await updateItem('workers', editingWorker.id, payload as never)
      : await createItem('workers', makeId('wrk'), payload as never);
    if (ok) setWorkerOpen(false);
  };

  // --- Handlers: Leave ---
  const openNewLeave = () => {
    const first = data.workers[0];
    setLvWorkerId(first?.id || '');
    setLvType('annual');
    setLvStart(today);
    setLvEnd(today);
    setLvDays('1');
    setLvPaid(true);
    setLvReason('');
    setLvNotes('');
    setLeaveOpen(true);
  };

  const handleSaveLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    const wk = data.workers.find((w) => w.id === lvWorkerId);
    if (!wk) return;
    const ok = await createItem('leaveRequests', makeId('lv'), {
      workerId: wk.id,
      workerName: clampStr(wk.fullName, 80),
      leaveType: lvType,
      startDate: safeDate(lvStart),
      endDate: safeDate(lvEnd),
      daysCount: clampNum(Number(lvDays), 0.5, 365),
      paidLeave: lvPaid,
      reason: clampStr(lvReason, 240),
      status: 'pending' as LeaveStatus,
      approvedBy: '',
      notes: clampStr(lvNotes, 240),
    } as never);
    if (ok) setLeaveOpen(false);
  };

  // --- Handlers: Payroll Runs ---
  const applyWorkerDefaultsToPayroll = (wk: WorkerProfile, start: string, end: string) => {
    setPrMethod(wk.paymentMethod);
    const matchingLogs = data.laborLogs.filter(
      (l) =>
        l.workerName.toLowerCase() === wk.fullName.toLowerCase() &&
        (!start || l.date >= start) &&
        (!end || l.date <= end)
    );
    const loggedHrs = round2(matchingLogs.reduce((s, l) => s + l.hoursWorked, 0));
    const loggedPieces = round2(matchingLogs.reduce((s, l) => s + l.pieceCount, 0));
    const loggedPiecePay = round2(matchingLogs.reduce((s, l) => s + l.pieceCount * l.pieceRate, 0));

    const cap = wk.payFrequency === 'weekly' ? 40 : wk.payFrequency === 'biweekly' ? 80 : 160;
    const regHrs = Math.min(cap, loggedHrs);
    const otHrs = Math.max(0, round2(loggedHrs - cap));

    const paidLeaveDays = data.leaveRequests
      .filter(
        (l) =>
          l.workerId === wk.id &&
          l.status === 'approved' &&
          l.paidLeave &&
          (!start || l.endDate >= start) &&
          (!end || l.startDate <= end)
      )
      .reduce((s, l) => s + l.daysCount, 0);

    const basePay = wk.baseSalary > 0 ? wk.baseSalary : 0;
    const hourlyPay = wk.baseSalary > 0 ? 0 : round2(regHrs * wk.hourlyRate);
    const otPay = round2(otHrs * wk.hourlyRate * wk.overtimeMultiplier);
    const leavePay = wk.baseSalary > 0 ? 0 : round2(paidLeaveDays * 8 * wk.hourlyRate);
    const gross = round2(basePay + hourlyPay + otPay + loggedPiecePay + leavePay);

    setPrRegHrs(String(regHrs));
    setPrOtHrs(String(otHrs));
    setPrPieceUnits(String(loggedPieces));
    setPrBasePay(String(basePay));
    setPrHourlyPay(String(hourlyPay));
    setPrOtPay(String(otPay));
    setPrPiecePay(String(loggedPiecePay));
    setPrLeavePay(String(leavePay));
    setPrTax(String(round2(gross * 0.12)));
    setPrSS(String(round2(gross * 0.06)));
  };

  const openNewPayroll = () => {
    setEditingRun(null);
    const first = data.workers.find((w) => w.status !== 'inactive') || data.workers[0];
    const start = `${today.slice(0, 7)}-01`;
    setPrRunCode(`PAY-${today.slice(0, 7)}`);
    setPrStart(start);
    setPrEnd(today);
    setPrPayDate(today);
    setPrWorkerId(first?.id || '');
    setPrBonus('0');
    setPrAdvance('0');
    setPrOtherDed('0');
    setPrRef('');
    setPrNotes('');
    if (first) {
      applyWorkerDefaultsToPayroll(first, start, today);
    } else {
      setPrRegHrs('0');
      setPrOtHrs('0');
      setPrPieceUnits('0');
      setPrBasePay('0');
      setPrHourlyPay('0');
      setPrOtPay('0');
      setPrPiecePay('0');
      setPrLeavePay('0');
      setPrTax('0');
      setPrSS('0');
    }
    setPayOpen(true);
  };

  const openEditPayroll = (run: PayrollRun) => {
    setEditingRun(run);
    setPrRunCode(run.runCode);
    setPrStart(run.periodStart);
    setPrEnd(run.periodEnd);
    setPrPayDate(run.payDate);
    setPrWorkerId(run.workerId);
    setPrRegHrs(String(run.regularHours));
    setPrOtHrs(String(run.overtimeHours));
    setPrPieceUnits(String(run.pieceUnits));
    setPrBasePay(String(run.basePay));
    setPrHourlyPay(String(run.hourlyPay));
    setPrOtPay(String(run.overtimePay));
    setPrPiecePay(String(run.piecePay));
    setPrLeavePay(String(run.paidLeavePay));
    setPrBonus(String(run.bonus));
    setPrTax(String(run.taxDeduction));
    setPrSS(String(run.socialSecurityDeduction));
    setPrAdvance(String(run.advanceDeduction));
    setPrOtherDed(String(run.otherDeduction));
    setPrMethod(run.paymentMethod);
    setPrRef(run.paymentRef);
    setPrNotes(run.notes);
    setPayOpen(true);
  };

  const handleSavePayroll = async (e: React.FormEvent) => {
    e.preventDefault();
    const wk = data.workers.find((w) => w.id === prWorkerId);
    if (!editingRun && !wk) return;

    const editable = {
      periodStart: safeDate(prStart),
      periodEnd: safeDate(prEnd),
      payDate: safeDate(prPayDate),
      regularHours: clampNum(Number(prRegHrs), 0, 1000),
      overtimeHours: clampNum(Number(prOtHrs), 0, 500),
      pieceUnits: clampNum(Number(prPieceUnits), 0, 1000000),
      basePay: clampNum(Number(prBasePay), 0, 10000000),
      hourlyPay: clampNum(Number(prHourlyPay), 0, 10000000),
      overtimePay: clampNum(Number(prOtPay), 0, 10000000),
      piecePay: clampNum(Number(prPiecePay), 0, 10000000),
      paidLeavePay: clampNum(Number(prLeavePay), 0, 10000000),
      bonus: clampNum(Number(prBonus), 0, 10000000),
      grossPay: clampNum(payrollCalc.gross, 0, 20000000),
      taxDeduction: clampNum(Number(prTax), 0, 10000000),
      socialSecurityDeduction: clampNum(Number(prSS), 0, 10000000),
      advanceDeduction: clampNum(Number(prAdvance), 0, 10000000),
      otherDeduction: clampNum(Number(prOtherDed), 0, 10000000),
      netPay: clampNum(payrollCalc.net, 0, 20000000),
      paymentMethod: prMethod,
      paymentRef: clampStr(prRef, 80),
      notes: clampStr(prNotes, 240),
    };

    if (editingRun) {
      const ok = await updateItem('payrollRuns', editingRun.id, {
        ...editable,
        status: editingRun.status,
        postedToLedger: editingRun.postedToLedger,
      } as never);
      if (ok) setPayOpen(false);
    } else if (wk) {
      const ok = await createItem('payrollRuns', makeId('pay'), {
        runCode: clampStr(prRunCode, 32),
        workerId: wk.id,
        workerName: clampStr(wk.fullName, 80),
        department: wk.department,
        status: 'draft' as PayrollStatus,
        postedToLedger: false,
        ...editable,
      } as never);
      if (ok) setPayOpen(false);
    }
  };

  const handlePayAndPost = async (run: PayrollRun) => {
    if (postingRunId) return;
    setPostingRunId(run.id);
    try {
      await postPayrollToLedger(run, run.paymentRef || `PAY-${run.runCode.slice(-4)}-${Date.now().toString(36).slice(-3).toUpperCase()}`);
    } finally {
      setPostingRunId(null);
    }
  };

  const handleExportContextCsv = () => {
    if (tab === 'roster') {
      exportToCsv('farm-workforce-roster', filteredWorkers as unknown as Record<string, unknown>[], [
        { key: 'employeeCode', label: 'Emp Code' },
        { key: 'fullName', label: 'Name' },
        { key: 'role', label: 'Role' },
        { key: 'department', label: 'Department' },
        { key: 'employmentType', label: 'Type' },
        { key: 'status', label: 'Status' },
        { key: 'payFrequency', label: 'Pay Frequency' },
        { key: 'baseSalary', label: 'Base Salary' },
        { key: 'hourlyRate', label: 'Hourly Rate' },
        { key: 'paymentMethod', label: 'Payment Method' },
        { key: 'certifications', label: 'Certifications' },
      ]);
      return;
    }
    if (tab === 'leave') {
      exportToCsv('farm-leave-register', filteredLeave as unknown as Record<string, unknown>[], [
        { key: 'workerName', label: 'Worker' },
        { key: 'leaveType', label: 'Leave Type' },
        { key: 'startDate', label: 'Start Date' },
        { key: 'endDate', label: 'End Date' },
        { key: 'daysCount', label: 'Days' },
        { key: 'paidLeave', label: 'Paid' },
        { key: 'status', label: 'Status' },
        { key: 'approvedBy', label: 'Approved By' },
      ]);
      return;
    }
    if (tab === 'payroll') {
      exportToCsv('farm-payroll-runs', filteredPayroll as unknown as Record<string, unknown>[], [
        { key: 'runCode', label: 'Run Code' },
        { key: 'payDate', label: 'Pay Date' },
        { key: 'workerName', label: 'Worker' },
        { key: 'department', label: 'Department' },
        { key: 'grossPay', label: 'Gross Pay' },
        { key: 'taxDeduction', label: 'Tax' },
        { key: 'socialSecurityDeduction', label: 'Social Security' },
        { key: 'advanceDeduction', label: 'Advance Recovery' },
        { key: 'otherDeduction', label: 'Other Deduction' },
        { key: 'netPay', label: 'Net Pay' },
        { key: 'paymentMethod', label: 'Method' },
        { key: 'paymentRef', label: 'Reference' },
        { key: 'status', label: 'Status' },
        { key: 'postedToLedger', label: 'Posted to Ledger' },
      ]);
      return;
    }
    if (tab === 'tasks') {
      exportToCsv('farm-work-orders', filteredTasks as unknown as Record<string, unknown>[], [
        { key: 'title', label: 'Title' },
        { key: 'module', label: 'Module' },
        { key: 'targetRef', label: 'Ref' },
        { key: 'assignee', label: 'Assignee' },
        { key: 'priority', label: 'Priority' },
        { key: 'dueDate', label: 'Due Date' },
        { key: 'estimatedHours', label: 'Est Hours' },
        { key: 'status', label: 'Status' },
      ]);
      return;
    }
    exportToCsv('farm-attendance-logs', filteredAttendance as unknown as Record<string, unknown>[], [
      { key: 'date', label: 'Date' },
      { key: 'workerName', label: 'Worker' },
      { key: 'role', label: 'Role' },
      { key: 'taskTitle', label: 'Task' },
      { key: 'hoursWorked', label: 'Hours' },
      { key: 'hourlyRate', label: 'Hourly Rate' },
      { key: 'pieceCount', label: 'Pieces' },
      { key: 'pieceRate', label: 'Piece Rate' },
      { key: 'totalPay', label: 'Total Pay' },
    ]);
  };

  const renderPrimaryAction = () => {
    if (tab === 'roster') {
      return (
        <button type="button" onClick={openNewWorker} className={btnPrimaryCls}>
          <Plus className="w-3.5 h-3.5" />
          Add worker
        </button>
      );
    }
    if (tab === 'attendance') {
      return (
        <button type="button" onClick={() => openNewLaborLog()} className={btnPrimaryCls}>
          <Plus className="w-3.5 h-3.5" />
          Log hours / output
        </button>
      );
    }
    if (tab === 'leave') {
      return (
        <button type="button" onClick={openNewLeave} className={btnPrimaryCls}>
          <Plus className="w-3.5 h-3.5" />
          Request leave
        </button>
      );
    }
    if (tab === 'payroll') {
      return (
        <button type="button" onClick={openNewPayroll} className={btnPrimaryCls}>
          <Plus className="w-3.5 h-3.5" />
          Generate pay run
        </button>
      );
    }
    return (
      <button type="button" onClick={openNewTask} className={btnPrimaryCls}>
        <Plus className="w-3.5 h-3.5" />
        New work order
      </button>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="overflow-x-auto pb-1">
          <SubTabBar<LaborTab>
            tabs={[
              { id: 'overview', label: 'Overview' },
              { id: 'tasks', label: 'Work Orders', count: data.tasks.length },
              { id: 'roster', label: 'Crew & HR', count: data.workers.length },
              { id: 'attendance', label: 'Time & Piece-Rate', count: data.laborLogs.length },
              { id: 'leave', label: 'Leave & Balances', count: metrics.pendingLeaves },
              { id: 'payroll', label: 'Payroll & Payslips', count: data.payrollRuns.length },
              { id: 'guide', label: 'Working Instructions' },
            ]}
            active={tab}
            onChange={setTab}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={seeding}
            onClick={() => void onLoadSampleLabor()}
            className={btnSecondaryCls}
          >
            <Database className="w-3.5 h-3.5" />
            {seeding ? 'Loading...' : 'Load sample crew'}
          </button>
          <button type="button" onClick={handleExportContextCsv} className={btnSecondaryCls}>
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          {renderPrimaryAction()}
        </div>
      </div>

      {/* ==================== OVERVIEW ==================== */}
      {tab === 'overview' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
            <MetricBlock
              label="Active Crew"
              value={String(metrics.activeWorkers)}
              sublabel={`${metrics.onLeaveWorkers} on leave · ${data.workers.length} total`}
              tone="good"
            />
            <MetricBlock
              label="Open Work Orders"
              value={String(metrics.openTasksCount)}
              sublabel={`${metrics.highPriorityOpen} high priority · ${metrics.openEstHours}h est.`}
              tone={metrics.highPriorityOpen > 0 ? 'warning' : 'default'}
            />
            <MetricBlock
              label="Hours Logged"
              value={`${metrics.totalHoursLogged.toFixed(1)} h`}
              sublabel={`${formatCurrency(metrics.totalLogWages, currency)} earned`}
            />
            <MetricBlock
              label="Leave Requests"
              value={`${metrics.pendingLeaves} pending`}
              sublabel={`${metrics.approvedLeaveDays} days approved`}
              tone={metrics.pendingLeaves > 0 ? 'warning' : 'default'}
            />
            <MetricBlock
              label="Payroll Due (Net)"
              value={formatCurrency(metrics.payrollLiability, currency)}
              sublabel={`Draft ${formatCurrency(metrics.draftPay, currency)} · Appr. ${formatCurrency(metrics.approvedPay, currency)}`}
              tone={metrics.approvedPay > 0 ? 'warning' : 'default'}
            />
            <MetricBlock
              label="Payroll Paid (Gross)"
              value={formatCurrency(metrics.paidGross, currency)}
              sublabel={`${formatCurrency(metrics.statutoryWithheld, currency)} statutory tax/SS`}
              tone="good"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Panel className="p-5 lg:col-span-2">
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                Gross Payroll Allocation by Department
              </h3>
              <p className="text-xs text-[#516056] mb-4">
                Total payroll runs (draft, approved, and paid) grouped across farm enterprises.
              </p>
              {metrics.deptChart.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#516056]">
                  Load sample crew & payroll or create a pay run to see department labor costs.
                </div>
              ) : (
                <div className="h-[240px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={metrics.deptChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E7ECE7" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#516056' }} />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#516056', fontFamily: 'IBM Plex Mono' }}
                        width={60}
                      />
                      <Tooltip
                        formatter={(v) => formatCurrency(Number(v ?? 0), currency)}
                        contentStyle={{
                          borderRadius: '8px',
                          border: '1px solid #D8E0D8',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="amount" name="Gross Payroll" fill="#1E5C3A" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Panel>

            <Panel className="p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold font-display text-[#141D17]">
                  Actionable Workforce Alerts
                </h3>
                <p className="text-xs text-[#516056]">Items needing manager approval or payout.</p>
              </div>
              <div className="space-y-2.5 text-xs">
                <button
                  type="button"
                  onClick={() => setTab('leave')}
                  className="w-full text-left p-3 rounded-lg border border-[#E7ECE7] hover:bg-[#F6F8F6] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-[#B46912] font-medium">
                    <CalendarClock className="w-4 h-4 shrink-0" />
                    Pending leave approvals
                  </div>
                  <span className="font-mono font-semibold tabular-nums text-[#141D17]">
                    {metrics.pendingLeaves}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('payroll')}
                  className="w-full text-left p-3 rounded-lg border border-[#E7ECE7] hover:bg-[#F6F8F6] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-[#1D5B79] font-medium">
                    <Wallet className="w-4 h-4 shrink-0" />
                    Unposted payroll runs
                  </div>
                  <span className="font-mono font-semibold tabular-nums text-[#141D17]">
                    {metrics.unpostedCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('tasks')}
                  className="w-full text-left p-3 rounded-lg border border-[#E7ECE7] hover:bg-[#F6F8F6] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-[#B42318] font-medium">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    High-priority open tasks
                  </div>
                  <span className="font-mono font-semibold tabular-nums text-[#141D17]">
                    {metrics.highPriorityOpen}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('roster')}
                  className="w-full text-left p-3 rounded-lg border border-[#E7ECE7] hover:bg-[#F6F8F6] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-[#1E5C3A] font-medium">
                    <Users className="w-4 h-4 shrink-0" />
                    Crew directory & certs
                  </div>
                  <span className="font-mono font-semibold tabular-nums text-[#141D17]">
                    {data.workers.length}
                  </span>
                </button>
              </div>
            </Panel>
          </div>
        </div>
      ) : null}

      {/* ==================== WORK ORDERS ==================== */}
      {tab === 'tasks' ? (
        <div className="space-y-4">
          <Panel className="p-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="relative sm:col-span-2">
                <Search className="w-3.5 h-3.5 text-[#6D7A71] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={taskSearch}
                  onChange={(e) => setTaskSearch(e.target.value)}
                  placeholder="Search work order, assignee, block..."
                  className={`${inputCls} pl-8 py-1.5 text-xs`}
                />
              </div>
              <select
                value={taskStatusFilter}
                onChange={(e) => setTaskStatusFilter(e.target.value as 'all' | TaskStatus)}
                className={`${inputCls} py-1.5 text-xs`}
              >
                <option value="all">All statuses</option>
                <option value="planned">Planned</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
              </select>
              <select
                value={taskModFilter}
                onChange={(e) => setTaskModFilter(e.target.value as 'all' | TaskModule)}
                className={`${inputCls} py-1.5 text-xs`}
              >
                <option value="all">All modules</option>
                <option value="crops">Crops</option>
                <option value="livestock">Livestock</option>
                <option value="inventory">Inventory</option>
                <option value="machinery">Machinery</option>
                <option value="compliance">Compliance</option>
              </select>
            </div>
          </Panel>

          <Panel className="overflow-hidden">
            {filteredTasks.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No matching work orders"
                  description="Assign irrigation, spraying, veterinary, or maintenance tasks to your farm crew."
                  actionLabel="New work order"
                  onAction={openNewTask}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Work Order</th>
                      <th className="py-2.5 px-4 font-medium">Module / Ref</th>
                      <th className="py-2.5 px-4 font-medium">Assignee</th>
                      <th className="py-2.5 px-4 font-medium">Due Date</th>
                      <th className="py-2.5 px-4 font-medium">Priority</th>
                      <th className="py-2.5 px-4 font-medium text-right">Est. Hrs</th>
                      <th className="py-2.5 px-4 font-medium">Status</th>
                      <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7ECE7]">
                    {filteredTasks.map((tk) => {
                      const conflict =
                        tk.status !== 'completed' ? leaveOverlapTaskConflict(tk.assignee, tk.dueDate) : null;
                      return (
                        <tr key={tk.id} className="hover:bg-[#F6F8F6]">
                          <td className="py-2.5 px-4 min-w-[210px]">
                            <div className="font-medium text-[#141D17]">{tk.title}</div>
                            <div className="text-[11px] text-[#516056]">{tk.notes || '—'}</div>
                          </td>
                          <td className="py-2.5 px-4 capitalize text-[#516056] whitespace-nowrap">
                            {tk.module} · {tk.targetRef || '—'}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <div className="text-[#141D17]">{tk.assignee}</div>
                            {conflict ? (
                              <div className="text-[10px] font-medium text-[#B42318]">
                                On {LEAVE_LABELS[conflict.leaveType]} ({conflict.startDate}–{conflict.endDate})
                              </div>
                            ) : null}
                          </td>
                          <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">
                            {tk.dueDate || '—'}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <StatusText
                              label={tk.priority}
                              tone={
                                tk.priority === 'high'
                                  ? 'alert'
                                  : tk.priority === 'medium'
                                    ? 'warning'
                                    : 'neutral'
                              }
                            />
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                            {tk.estimatedHours} h
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <StatusText
                              label={tk.status}
                              tone={
                                tk.status === 'completed'
                                  ? 'good'
                                  : tk.status === 'in_progress'
                                    ? 'water'
                                    : 'neutral'
                              }
                            />
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              {tk.status !== 'completed' ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditTask(tk)}
                                    aria-label="Edit work order"
                                    className="p-1 text-[#6D7A71] hover:text-[#141D17] cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  {tk.status === 'planned' ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void updateItem('tasks', tk.id, { status: 'in_progress' } as never)
                                      }
                                      className="text-xs font-medium text-[#1D5B79] hover:underline cursor-pointer"
                                    >
                                      Start
                                    </button>
                                  ) : null}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void updateItem('tasks', tk.id, { status: 'completed' } as never)
                                    }
                                    className="text-xs font-medium text-[#1E5C3A] hover:underline cursor-pointer"
                                  >
                                    Complete
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openNewLaborLog(tk)}
                                  className="text-xs font-medium text-[#1D5B79] hover:underline cursor-pointer"
                                >
                                  Log time
                                </button>
                              )}
                              <DeleteButton onClick={() => void deleteItem('tasks', tk.id)} />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      ) : null}

      {/* ==================== CREW & HR DIRECTORY ==================== */}
      {tab === 'roster' ? (
        <div className="space-y-4">
          <Panel className="p-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="relative sm:col-span-2">
                <Search className="w-3.5 h-3.5 text-[#6D7A71] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={rosterSearch}
                  onChange={(e) => setRosterSearch(e.target.value)}
                  placeholder="Search name, code, role, certification..."
                  className={`${inputCls} pl-8 py-1.5 text-xs`}
                />
              </div>
              <select
                value={rosterDeptFilter}
                onChange={(e) => setRosterDeptFilter(e.target.value as 'all' | WorkerDepartment)}
                className={`${inputCls} py-1.5 text-xs`}
              >
                <option value="all">All departments</option>
                {Object.entries(DEPT_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <select
                value={rosterStatusFilter}
                onChange={(e) => setRosterStatusFilter(e.target.value as 'all' | WorkerStatus)}
                className={`${inputCls} py-1.5 text-xs`}
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="on_leave">On Leave</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </Panel>

          <Panel className="overflow-hidden">
            {filteredWorkers.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No workers in directory"
                  description="Add permanent staff, seasonal harvest crew, or contractors with pay terms, leave entitlements, and certifications."
                  actionLabel="Add worker"
                  onAction={openNewWorker}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Employee</th>
                      <th className="py-2.5 px-4 font-medium">Role & Dept</th>
                      <th className="py-2.5 px-4 font-medium">Terms</th>
                      <th className="py-2.5 px-4 font-medium text-right">Compensation</th>
                      <th className="py-2.5 px-4 font-medium text-right">Leave Left (A/S)</th>
                      <th className="py-2.5 px-4 font-medium">Payment</th>
                      <th className="py-2.5 px-4 font-medium">Status</th>
                      <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7ECE7]">
                    {filteredWorkers.map((w) => {
                      const bal = leaveBalances.get(w.id) || {
                        annualUsed: 0,
                        sickUsed: 0,
                        otherUsed: 0,
                        pendingDays: 0,
                      };
                      const annLeft = Math.max(0, w.annualLeaveEntitlement - bal.annualUsed);
                      const sickLeft = Math.max(0, w.sickLeaveEntitlement - bal.sickUsed);
                      return (
                        <tr key={w.id} className="hover:bg-[#F6F8F6]">
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setViewingWorker(w)}
                              className="text-left hover:text-[#1E5C3A] cursor-pointer"
                            >
                              <div className="font-medium text-[#141D17] hover:underline">
                                {w.fullName}
                              </div>
                              <div className="text-[11px] font-mono text-[#7A887E]">
                                {w.employeeCode}
                              </div>
                            </button>
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="text-[#141D17]">{w.role}</div>
                            <div className="text-[11px] text-[#516056]">
                              {DEPT_LABELS[w.department]}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-[#516056] whitespace-nowrap">
                            <div>{EMP_TYPE_LABELS[w.employmentType]}</div>
                            <div className="text-[11px] capitalize">{w.payFrequency} · OT {w.overtimeMultiplier}×</div>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                            {w.baseSalary > 0 ? (
                              <div className="text-[#141D17] font-medium">
                                {formatCurrency(w.baseSalary, currency)}/mo
                              </div>
                            ) : null}
                            <div className="text-[#516056]">
                              {formatCurrency(w.hourlyRate, currency)}/h
                              {w.pieceRateDefault > 0 ? ` · ${formatCurrency(w.pieceRateDefault, currency)}/u` : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                            <span className="text-[#1E5C3A] font-medium">{annLeft}d</span>
                            <span className="text-[#7A887E]"> / </span>
                            <span className="text-[#1D5B79]">{sickLeft}d</span>
                          </td>
                          <td className="py-2.5 px-4 text-[#516056] whitespace-nowrap">
                            <div>{PAY_METHOD_LABELS[w.paymentMethod]}</div>
                            <div className="text-[11px] font-mono text-[#7A887E]">
                              {w.paymentAccountRef || '—'}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <StatusText
                              label={w.status}
                              tone={
                                w.status === 'active'
                                  ? 'good'
                                  : w.status === 'on_leave'
                                    ? 'warning'
                                    : 'neutral'
                              }
                            />
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditWorker(w)}
                                aria-label="Edit worker"
                                className="p-1.5 text-[#6D7A71] hover:text-[#141D17] hover:bg-[#EEF2EE] rounded-md cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <DeleteButton onClick={() => void deleteItem('workers', w.id)} />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      ) : null}

      {/* ==================== TIME & PIECE-RATE ATTENDANCE ==================== */}
      {tab === 'attendance' ? (
        <div className="space-y-4">
          <Panel className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-[#6D7A71] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={attSearch}
                onChange={(e) => setAttSearch(e.target.value)}
                placeholder="Search worker, task, role, date..."
                className={`${inputCls} pl-8 py-1.5 text-xs`}
              />
            </div>
            <div className="text-xs text-[#516056] font-mono tabular-nums">
              {filteredAttendance.length} shifts ·{' '}
              {filteredAttendance.reduce((s, l) => s + l.hoursWorked, 0).toFixed(1)} hrs ·{' '}
              <span className="font-semibold text-[#1E5C3A]">
                {formatCurrency(
                  filteredAttendance.reduce((s, l) => s + l.totalPay, 0),
                  currency
                )}
              </span>
            </div>
          </Panel>

          <Panel className="overflow-hidden">
            {filteredAttendance.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No attendance or piece-rate logs"
                  description="Record daily hours worked and harvest piece-rate output to feed directly into payroll runs."
                  actionLabel="Log hours / output"
                  onAction={() => openNewLaborLog()}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Date</th>
                      <th className="py-2.5 px-4 font-medium">Worker</th>
                      <th className="py-2.5 px-4 font-medium">Task</th>
                      <th className="py-2.5 px-4 font-medium text-right">Hourly</th>
                      <th className="py-2.5 px-4 font-medium text-right">Piece-Rate</th>
                      <th className="py-2.5 px-4 font-medium text-right">Total Pay</th>
                      <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7ECE7]">
                    {filteredAttendance.map((l) => (
                      <tr key={l.id} className="hover:bg-[#F6F8F6]">
                        <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">
                          {l.date}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-[#141D17]">{l.workerName}</div>
                          <div className="text-[11px] text-[#516056]">{l.role || 'Crew'}</div>
                        </td>
                        <td className="py-2.5 px-4 text-[#516056]">{l.taskTitle || '—'}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          {l.hourlyRate > 0
                            ? `${l.hoursWorked}h × ${formatCurrency(l.hourlyRate, currency)}`
                            : `${l.hoursWorked}h`}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          {l.pieceCount > 0
                            ? `${l.pieceCount} ${l.unitLabel} × ${formatCurrency(l.pieceRate, currency)}`
                            : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-[#141D17] whitespace-nowrap">
                          {formatCurrency(l.totalPay, currency)}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditLaborLog(l)}
                              aria-label="Edit log"
                              className="p-1.5 text-[#6D7A71] hover:text-[#141D17] hover:bg-[#EEF2EE] rounded-md cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <DeleteButton onClick={() => void deleteItem('laborLogs', l.id)} />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      ) : null}

      {/* ==================== LEAVE & BALANCES ==================== */}
      {tab === 'leave' ? (
        <div className="space-y-6">
          {/* Worker Entitlements & Balances Matrix */}
          {data.workers.length > 0 ? (
            <Panel className="overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E7ECE7]">
                <h3 className="text-sm font-semibold font-display text-[#141D17]">
                  Annual & Sick Leave Balances by Worker
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Employee</th>
                      <th className="py-2.5 px-4 font-medium text-right">Annual Ent.</th>
                      <th className="py-2.5 px-4 font-medium text-right">Annual Used</th>
                      <th className="py-2.5 px-4 font-medium text-right">Annual Remaining</th>
                      <th className="py-2.5 px-4 font-medium text-right">Sick Ent.</th>
                      <th className="py-2.5 px-4 font-medium text-right">Sick Used</th>
                      <th className="py-2.5 px-4 font-medium text-right">Sick Remaining</th>
                      <th className="py-2.5 px-4 font-medium text-right">Other Approved</th>
                      <th className="py-2.5 px-4 font-medium text-right">Pending</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7ECE7]">
                    {data.workers.map((w) => {
                      const b = leaveBalances.get(w.id) || {
                        annualUsed: 0,
                        sickUsed: 0,
                        otherUsed: 0,
                        pendingDays: 0,
                      };
                      const annRem = w.annualLeaveEntitlement - b.annualUsed;
                      const sickRem = w.sickLeaveEntitlement - b.sickUsed;
                      return (
                        <tr key={w.id} className="hover:bg-[#F6F8F6]">
                          <td className="py-2.5 px-4 font-medium text-[#141D17] whitespace-nowrap">
                            {w.fullName}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#516056]">
                            {w.annualLeaveEntitlement}d
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#516056]">
                            {b.annualUsed}d
                          </td>
                          <td
                            className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${
                              annRem < 0 ? 'text-[#B42318]' : 'text-[#1E5C3A]'
                            }`}
                          >
                            {annRem}d
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#516056]">
                            {w.sickLeaveEntitlement}d
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#516056]">
                            {b.sickUsed}d
                          </td>
                          <td
                            className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${
                              sickRem < 0 ? 'text-[#B42318]' : 'text-[#1D5B79]'
                            }`}
                          >
                            {sickRem}d
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#516056]">
                            {b.otherUsed}d
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#B46912]">
                            {b.pendingDays > 0 ? `${b.pendingDays}d` : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Panel>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <SubTabBar<'all' | LeaveStatus>
              tabs={[
                { id: 'all', label: 'All Requests', count: data.leaveRequests.length },
                {
                  id: 'pending',
                  label: 'Pending',
                  count: data.leaveRequests.filter((l) => l.status === 'pending').length,
                },
                {
                  id: 'approved',
                  label: 'Approved',
                  count: data.leaveRequests.filter((l) => l.status === 'approved').length,
                },
                {
                  id: 'rejected',
                  label: 'Rejected',
                  count: data.leaveRequests.filter((l) => l.status === 'rejected').length,
                },
              ]}
              active={leaveFilter}
              onChange={setLeaveFilter}
            />
          </div>

          <Panel className="overflow-hidden">
            {filteredLeave.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No leave requests"
                  description="Submit and approve annual, sick, parental, compassionate, unpaid, or public holiday leave requests."
                  actionLabel="Request leave"
                  onAction={openNewLeave}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Worker</th>
                      <th className="py-2.5 px-4 font-medium">Leave Type</th>
                      <th className="py-2.5 px-4 font-medium">Dates</th>
                      <th className="py-2.5 px-4 font-medium text-right">Days</th>
                      <th className="py-2.5 px-4 font-medium">Pay Status</th>
                      <th className="py-2.5 px-4 font-medium">Reason</th>
                      <th className="py-2.5 px-4 font-medium">Status</th>
                      <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7ECE7]">
                    {filteredLeave.map((lv) => (
                      <tr key={lv.id} className="hover:bg-[#F6F8F6]">
                        <td className="py-2.5 px-4 font-medium text-[#141D17] whitespace-nowrap">
                          {lv.workerName}
                        </td>
                        <td className="py-2.5 px-4 text-[#516056] whitespace-nowrap">
                          {LEAVE_LABELS[lv.leaveType]}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap text-[#516056]">
                          {lv.startDate} → {lv.endDate}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#141D17]">
                          {lv.daysCount}d
                        </td>
                        <td className="py-2.5 px-4 text-[#516056]">
                          {lv.paidLeave ? 'Paid' : 'Unpaid'}
                        </td>
                        <td className="py-2.5 px-4 text-[#516056] max-w-[200px] truncate">
                          {lv.reason || '—'}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <StatusText
                            label={lv.status}
                            tone={
                              lv.status === 'approved'
                                ? 'good'
                                : lv.status === 'pending'
                                  ? 'warning'
                                  : lv.status === 'rejected'
                                    ? 'alert'
                                    : 'neutral'
                            }
                          />
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2.5">
                            {lv.status === 'pending' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void updateItem('leaveRequests', lv.id, {
                                      status: 'approved',
                                      approvedBy: data.profile?.displayName || 'Farm Manager',
                                      notes: lv.notes,
                                    } as never)
                                  }
                                  className="text-xs font-medium text-[#1E5C3A] hover:underline cursor-pointer"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void updateItem('leaveRequests', lv.id, {
                                      status: 'rejected',
                                      approvedBy: data.profile?.displayName || 'Farm Manager',
                                      notes: lv.notes,
                                    } as never)
                                  }
                                  className="text-xs font-medium text-[#B42318] hover:underline cursor-pointer"
                                >
                                  Reject
                                </button>
                              </>
                            ) : lv.status === 'approved' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void updateItem('leaveRequests', lv.id, {
                                    status: 'cancelled',
                                    approvedBy: lv.approvedBy,
                                    notes: lv.notes,
                                  } as never)
                                }
                                className="text-xs font-medium text-[#B46912] hover:underline cursor-pointer"
                              >
                                Cancel
                              </button>
                            ) : (
                              <span className="text-[11px] text-[#7A887E]">Closed</span>
                            )}
                            <DeleteButton onClick={() => void deleteItem('leaveRequests', lv.id)} />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      ) : null}

      {/* ==================== PAYROLL & PAYSLIPS ==================== */}
      {tab === 'payroll' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricBlock
              label="Draft Runs (Net)"
              value={formatCurrency(metrics.draftPay, currency)}
              sublabel="Editable before approval"
            />
            <MetricBlock
              label="Approved Pending Payout"
              value={formatCurrency(metrics.approvedPay, currency)}
              sublabel="Ready for disbursement"
              tone={metrics.approvedPay > 0 ? 'warning' : 'default'}
            />
            <MetricBlock
              label="Total Paid (Net)"
              value={formatCurrency(metrics.paidNet, currency)}
              sublabel={`Gross ${formatCurrency(metrics.paidGross, currency)}`}
              tone="good"
            />
            <MetricBlock
              label="Statutory Withheld"
              value={formatCurrency(metrics.statutoryWithheld, currency)}
              sublabel="Tax + social security"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <SubTabBar<'all' | PayrollStatus>
              tabs={[
                { id: 'all', label: 'All Payslips', count: data.payrollRuns.length },
                {
                  id: 'draft',
                  label: 'Draft',
                  count: data.payrollRuns.filter((p) => p.status === 'draft').length,
                },
                {
                  id: 'approved',
                  label: 'Approved',
                  count: data.payrollRuns.filter((p) => p.status === 'approved').length,
                },
                {
                  id: 'paid',
                  label: 'Paid',
                  count: data.payrollRuns.filter((p) => p.status === 'paid').length,
                },
              ]}
              active={payrollFilter}
              onChange={setPayrollFilter}
            />
            <span className="text-xs text-[#516056]">
              Paying posts Gross Payroll directly to Financials under <span className="font-medium text-[#141D17]">Payroll &amp; Wages</span>.
            </span>
          </div>

          <Panel className="overflow-hidden">
            {filteredPayroll.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No payroll runs generated"
                  description="Calculate gross pay, overtime, piece-rate output, paid leave, bonuses, statutory deductions, and net disbursement with printable payslips."
                  actionLabel="Generate pay run"
                  onAction={openNewPayroll}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Run / Pay Date</th>
                      <th className="py-2.5 px-4 font-medium">Employee</th>
                      <th className="py-2.5 px-4 font-medium text-right">Gross Pay</th>
                      <th className="py-2.5 px-4 font-medium text-right">Deductions</th>
                      <th className="py-2.5 px-4 font-medium text-right">Net Pay</th>
                      <th className="py-2.5 px-4 font-medium">Method / Ref</th>
                      <th className="py-2.5 px-4 font-medium">Status</th>
                      <th className="py-2.5 px-4 font-medium">Ledger</th>
                      <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7ECE7]">
                    {filteredPayroll.map((p) => {
                      const totalDed = round2(
                        p.taxDeduction +
                          p.socialSecurityDeduction +
                          p.advanceDeduction +
                          p.otherDeduction
                      );
                      return (
                        <tr key={p.id} className="hover:bg-[#F6F8F6]">
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <div className="font-mono font-medium text-[#141D17]">{p.runCode}</div>
                            <div className="text-[11px] font-mono text-[#7A887E]">{p.payDate}</div>
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <div className="font-medium text-[#141D17]">{p.workerName}</div>
                            <div className="text-[11px] text-[#516056]">
                              {DEPT_LABELS[p.department]}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#141D17] whitespace-nowrap">
                            {formatCurrency(p.grossPay, currency)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#B42318] whitespace-nowrap">
                            -{formatCurrency(totalDed, currency)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#1E5C3A] whitespace-nowrap">
                            {formatCurrency(p.netPay, currency)}
                          </td>
                          <td className="py-2.5 px-4 text-[#516056] whitespace-nowrap">
                            <div>{PAY_METHOD_LABELS[p.paymentMethod]}</div>
                            <div className="text-[11px] font-mono text-[#7A887E]">
                              {p.paymentRef || '—'}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <StatusText
                              label={p.status}
                              tone={
                                p.status === 'paid'
                                  ? 'good'
                                  : p.status === 'approved'
                                    ? 'water'
                                    : 'warning'
                              }
                            />
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            {p.postedToLedger ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E5C3A]">
                                <CheckCircle2 className="w-3 h-3" />
                                Posted
                              </span>
                            ) : (
                              <span className="text-[11px] text-[#7A887E]">Pending</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setPreviewRun(p)}
                                aria-label="View printable payslip"
                                className="p-1 text-[#516056] hover:text-[#1E5C3A] cursor-pointer"
                                title="View / Print Payslip"
                              >
                                <FileText className="w-3.5 h-3.5" />
                              </button>
                              {p.status === 'draft' ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditPayroll(p)}
                                    aria-label="Edit payroll run"
                                    className="p-1 text-[#6D7A71] hover:text-[#141D17] cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void updateItem('payrollRuns', p.id, {
                                        status: 'approved',
                                        paymentRef: p.paymentRef,
                                        postedToLedger: p.postedToLedger,
                                        notes: p.notes,
                                      } as never)
                                    }
                                    className="text-xs font-medium text-[#1D5B79] hover:underline cursor-pointer"
                                  >
                                    Approve
                                  </button>
                                </>
                              ) : null}
                              {!p.postedToLedger ? (
                                <button
                                  type="button"
                                  disabled={postingRunId === p.id}
                                  onClick={() => void handlePayAndPost(p)}
                                  className="text-xs font-medium text-[#1E5C3A] hover:underline cursor-pointer disabled:opacity-50"
                                >
                                  {postingRunId === p.id
                                    ? 'Posting...'
                                    : p.status === 'paid'
                                      ? 'Post to GL'
                                      : 'Pay & post'}
                                </button>
                              ) : null}
                              <DeleteButton onClick={() => void deleteItem('payrollRuns', p.id)} />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      ) : null}

      {/* ==================== WORKING INSTRUCTIONS ==================== */}
      {tab === 'guide' ? (
        <div className="space-y-6">
          <Panel className="overflow-hidden">
            <div className="relative h-44 sm:h-52 w-full">
              <img
                src="/src/assets/images/crop_field_scouting_1798015732739.jpg"
                alt="Farm workforce inspecting field operations"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#141D17]/80 via-[#141D17]/35 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-white/85 mb-1">
                    <BookOpen className="w-3.5 h-3.5" />
                    Commercial Workforce & Payroll Handbook
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold font-display text-white">
                    Labor, Leave & Payroll Operating Procedures
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={() => void onLoadSampleLabor()}
                    className="px-3.5 py-2 text-xs font-medium bg-white/80 backdrop-blur-md border border-white/60 text-[#141D17] rounded-lg hover:bg-white/95 cursor-pointer transition-colors"
                  >
                    {seeding ? 'Loading...' : 'Load sample crew'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('payroll')}
                    className="px-3.5 py-2 text-xs font-medium bg-[#1E5C3A] text-white rounded-lg hover:bg-[#17492E] cursor-pointer"
                  >
                    Open Payroll &amp; Payslips
                  </button>
                </div>
              </div>
            </div>
          </Panel>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              {
                num: '01',
                title: 'Onboarding Crew & Compensation Terms',
                body: 'Add permanent, part-time, seasonal, and contractor workers in Crew & HR. Configure employee codes, department allocation, base monthly salary or hourly rate, default piece rate, overtime multiplier (e.g., 1.5×), annual/sick leave entitlements, certifications (Pesticide Applicator, CDL, Food Safety), and masked payment references.',
              },
              {
                num: '02',
                title: 'Work Order Scheduling & Leave Conflicts',
                body: 'Assign field, livestock, fleet, inventory, or compliance tasks with priority, target references, due dates, and estimated hours. The Work Orders table automatically warns you whenever an assigned worker has an approved leave window overlapping the task due date. Completed tasks lock automatically for audit records.',
              },
              {
                num: '03',
                title: 'Daily Attendance, Shifts & Piece-Rate Output',
                body: 'Log shifts in Time & Piece-Rate (or click Log time straight from a completed work order). Selecting a worker auto-fills their hourly and piece rates. Both hourly and piece-rate harvest weights combine accurately into total wages earned for the period.',
              },
              {
                num: '04',
                title: 'Leave Requests, Entitlements & Approvals',
                body: 'Manage annual, sick, parental, compassionate, unpaid, and public holiday leave. The leave balance matrix subtracts approved days automatically and warns before approving requests exceeding entitlement. Rejected and cancelled requests remain archived for compliance audits.',
              },
              {
                num: '05',
                title: 'Payroll Runs, Deductions, Payslips & Financials Sync',
                body: 'Create draft payslips in Payroll & Payslips and click Pull from logs & leave to auto-calculate regular hours, overtime, piece units, and paid leave. Add bonuses, statutory tax, social security, salary advances, or other deductions, then approve and click Pay & post. Gross payroll atomically writes into Financials under Payroll & Wages, preventing double-counting, and printable PDF payslips are ready immediately.',
              },
            ].map((s) => (
              <Panel key={s.num} className="p-5 space-y-2">
                <div className="font-mono text-xs font-semibold text-[#1E5C3A]">SOP {s.num}</div>
                <h3 className="text-sm font-semibold font-display text-[#141D17]">{s.title}</h3>
                <p className="text-xs leading-relaxed text-[#516056]">{s.body}</p>
              </Panel>
            ))}
          </div>

          <Panel className="overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E7ECE7]">
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                Commercial Payroll & Leave Policy Matrix
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Employment Type</th>
                    <th className="py-2.5 px-4 font-medium">Typical Pay Frequency</th>
                    <th className="py-2.5 px-4 font-medium">Overtime Rule</th>
                    <th className="py-2.5 px-4 font-medium">Leave Policy</th>
                    <th className="py-2.5 px-4 font-medium">GL Posting Account</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7ECE7] text-[#516056]">
                  <tr>
                    <td className="py-2.5 px-4 font-medium text-[#141D17]">Full-Time Salaried / Hourly</td>
                    <td className="py-2.5 px-4">Monthly or Bi-weekly</td>
                    <td className="py-2.5 px-4">1.5× over 40h/wk (160h/mo)</td>
                    <td className="py-2.5 px-4">Annual + Sick + Parental + Holidays</td>
                    <td className="py-2.5 px-4 font-mono">Payroll &amp; Wages (labor)</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-medium text-[#141D17]">Part-Time</td>
                    <td className="py-2.5 px-4">Monthly or Bi-weekly</td>
                    <td className="py-2.5 px-4">1.5× beyond scheduled cap</td>
                    <td className="py-2.5 px-4">Pro-rated Annual &amp; Sick</td>
                    <td className="py-2.5 px-4 font-mono">Payroll &amp; Wages (labor)</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-medium text-[#141D17]">Seasonal Harvest Crew</td>
                    <td className="py-2.5 px-4">Weekly or Bi-weekly</td>
                    <td className="py-2.5 px-4">Hourly + Piece-rate per kg/crate</td>
                    <td className="py-2.5 px-4">Accrued / Paid sick per law</td>
                    <td className="py-2.5 px-4 font-mono">Payroll &amp; Wages (labor)</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-medium text-[#141D17]">Contractor / Relief</td>
                    <td className="py-2.5 px-4">Weekly / Per Invoice</td>
                    <td className="py-2.5 px-4">Agreed flat or hourly rate</td>
                    <td className="py-2.5 px-4">Unpaid / N/A</td>
                    <td className="py-2.5 px-4 font-mono">Payroll &amp; Wages (labor)</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      ) : null}

      {/* ==================== MODALS ==================== */}

      {/* Task Modal */}
      <Modal
        open={taskOpen}
        title={editingTask ? 'Edit Work Order' : 'Assign Work Order'}
        onClose={() => setTaskOpen(false)}
      >
        <form onSubmit={handleSaveTask} className="space-y-4">
          <FieldLabel label="Work Order Title">
            <input
              required
              maxLength={140}
              value={tTitle}
              onChange={(e) => setTTitle(e.target.value)}
              className={inputCls}
              placeholder="Irrigate East Terrace Block B"
            />
          </FieldLabel>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FieldLabel label="Module">
              <select
                value={tMod}
                disabled={Boolean(editingTask)}
                onChange={(e) => setTMod(e.target.value as TaskModule)}
                className={`${inputCls} disabled:bg-[#F1F5F1]`}
              >
                <option value="crops">Crops</option>
                <option value="livestock">Livestock</option>
                <option value="inventory">Inventory</option>
                <option value="machinery">Machinery</option>
                <option value="compliance">Compliance</option>
              </select>
            </FieldLabel>
            <FieldLabel label="Target Ref">
              <input
                maxLength={80}
                disabled={Boolean(editingTask)}
                value={tRef}
                onChange={(e) => setTRef(e.target.value)}
                className={`${inputCls} disabled:bg-[#F1F5F1]`}
                placeholder="BLK-B"
              />
            </FieldLabel>
            <FieldLabel label="Priority">
              <select
                value={tPriority}
                onChange={(e) => setTPriority(e.target.value as TaskPriority)}
                className={inputCls}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </FieldLabel>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FieldLabel label="Assignee">
              <input
                required
                list="farm-worker-names"
                maxLength={80}
                value={tAssignee}
                onChange={(e) => setTAssignee(e.target.value)}
                className={inputCls}
                placeholder="Select or type name"
              />
              <datalist id="farm-worker-names">
                {data.workers.map((w) => (
                  <option key={w.id} value={w.fullName} />
                ))}
              </datalist>
            </FieldLabel>
            <FieldLabel label="Due Date">
              <input
                type="date"
                value={tDue}
                onChange={(e) => setTDue(e.target.value)}
                className={inputCls}
              />
            </FieldLabel>
            <FieldLabel label="Est. Hours">
              <input
                type="number"
                step="0.5"
                min="0"
                value={tHours}
                onChange={(e) => setTHours(e.target.value)}
                className={inputCls}
              />
            </FieldLabel>
          </div>
          {(() => {
            const c = leaveOverlapTaskConflict(tAssignee, tDue);
            return c ? (
              <div className="p-2.5 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#B42318]">
                Scheduling alert: {c.workerName} has approved {LEAVE_LABELS[c.leaveType]} from {c.startDate} to {c.endDate}.
              </div>
            ) : null;
          })()}
          <FieldLabel label="Instructions">
            <textarea
              rows={2}
              maxLength={300}
              value={tNotes}
              onChange={(e) => setTNotes(e.target.value)}
              className={inputCls}
            />
          </FieldLabel>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setTaskOpen(false)} className={btnSecondaryCls}>
              Cancel
            </button>
            <button type="submit" className={btnPrimaryCls}>
              {editingTask ? 'Save changes' : 'Assign work order'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Attendance / Piece-Rate Log Modal */}
      <Modal
        open={lbrOpen}
        title={editingLog ? 'Edit Time & Output Log' : 'Log Time & Piece-Rate Wages'}
        onClose={() => setLbrOpen(false)}
      >
        <form onSubmit={handleSaveLaborLog} className="space-y-4">
          {!editingLog && data.workers.length > 0 ? (
            <FieldLabel label="Pick from Crew Directory (auto-fills rate)">
              <select
                value={wSelectedId}
                onChange={(e) => handleSelectLogWorker(e.target.value)}
                className={inputCls}
              >
                <option value="">— Manual entry —</option>
                {data.workers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.fullName} ({w.role} · {formatCurrency(w.hourlyRate, currency)}/h)
                  </option>
                ))}
              </select>
            </FieldLabel>
          ) : null}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FieldLabel label="Worker Name">
              <input
                required
                disabled={Boolean(editingLog)}
                maxLength={80}
                value={wName}
                onChange={(e) => setWName(e.target.value)}
                className={`${inputCls} disabled:bg-[#F1F5F1]`}
              />
            </FieldLabel>
            <FieldLabel label="Role">
              <input
                maxLength={60}
                disabled={Boolean(editingLog)}
                value={wRole}
                onChange={(e) => setWRole(e.target.value)}
                className={`${inputCls} disabled:bg-[#F1F5F1]`}
              />
            </FieldLabel>
            <FieldLabel label="Date">
              <input
                required
                disabled={Boolean(editingLog)}
                type="date"
                value={wDate}
                onChange={(e) => setWDate(e.target.value)}
                className={`${inputCls} disabled:bg-[#F1F5F1]`}
              />
            </FieldLabel>
          </div>
          <FieldLabel label="Task Completed">
            <input
              maxLength={120}
              disabled={Boolean(editingLog)}
              value={wTask}
              onChange={(e) => setWTask(e.target.value)}
              className={`${inputCls} disabled:bg-[#F1F5F1]`}
              placeholder="Harvesting organic tomatoes"
            />
          </FieldLabel>
          <div className="grid grid-cols-2 gap-4">
            <FieldLabel label="Hours Worked">
              <input
                type="number"
                step="0.5"
                min="0"
                value={wHours}
                onChange={(e) => setWHours(e.target.value)}
                className={inputCls}
              />
            </FieldLabel>
            <FieldLabel label={`Hourly Rate (${currency})`}>
              <input
                type="number"
                step="0.5"
                min="0"
                value={wRate}
                onChange={(e) => setWRate(e.target.value)}
                className={inputCls}
              />
            </FieldLabel>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <FieldLabel label="Piece Count">
              <input
                type="number"
                step="1"
                min="0"
                value={wPieces}
                onChange={(e) => setWPieces(e.target.value)}
                className={inputCls}
              />
            </FieldLabel>
            <FieldLabel label={`Rate / Unit (${currency})`}>
              <input
                type="number"
                step="0.01"
                min="0"
                value={wPieceRate}
                onChange={(e) => setWPieceRate(e.target.value)}
                className={inputCls}
              />
            </FieldLabel>
            <FieldLabel label="Unit">
              <input
                maxLength={24}
                disabled={Boolean(editingLog)}
                value={wUnit}
                onChange={(e) => setWUnit(e.target.value)}
                className={`${inputCls} disabled:bg-[#F1F5F1]`}
                placeholder="kg"
              />
            </FieldLabel>
          </div>
          <div className="p-3 glass-subtle rounded-xl flex items-center justify-between text-sm">
            <span className="text-[#516056]">Computed Total Wage</span>
            <span className="font-mono font-semibold tabular-nums text-[#1E5C3A]">
              {formatCurrency(computedLogPay, currency)}
            </span>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setLbrOpen(false)} className={btnSecondaryCls}>
              Cancel
            </button>
            <button type="submit" className={btnPrimaryCls}>
              {editingLog ? 'Update log' : 'Save payroll log'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Worker HR Create/Edit Modal */}
      <Modal
        open={workerOpen}
        title={editingWorker ? `Edit Worker — ${editingWorker.employeeCode}` : 'Add Crew Member'}
        onClose={() => setWorkerOpen(false)}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveWorker} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FieldLabel label="Employee Code">
              <input required maxLength={24} value={wkCode} onChange={(e) => setWkCode(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Full Name">
              <input required maxLength={80} value={wkName} onChange={(e) => setWkName(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Role / Title">
              <input required maxLength={60} value={wkRole} onChange={(e) => setWkRole(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <FieldLabel label="Department">
              <select value={wkDept} onChange={(e) => setWkDept(e.target.value as WorkerDepartment)} className={inputCls}>
                {Object.entries(DEPT_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Employment Type">
              <select value={wkEmpType} onChange={(e) => setWkEmpType(e.target.value as EmploymentType)} className={inputCls}>
                {Object.entries(EMP_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Status">
              <select value={wkStatus} onChange={(e) => setWkStatus(e.target.value as WorkerStatus)} className={inputCls}>
                <option value="active">Active</option>
                <option value="on_leave">On Leave</option>
                <option value="inactive">Inactive</option>
              </select>
            </FieldLabel>
            <FieldLabel label="Hire Date">
              <input type="date" value={wkHireDate} onChange={(e) => setWkHireDate(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
            <FieldLabel label="Pay Cycle">
              <select value={wkPayFreq} onChange={(e) => setWkPayFreq(e.target.value as PayFrequency)} className={inputCls}>
                <option value="weekly">Weekly</option>
                <option value="biweekly">Bi-weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </FieldLabel>
            <FieldLabel label={`Base (${currency})`}>
              <input type="number" step="1" min="0" value={wkSalary} onChange={(e) => setWkSalary(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label={`Hourly (${currency})`}>
              <input type="number" step="0.5" min="0" value={wkHourly} onChange={(e) => setWkHourly(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Piece Rate">
              <input type="number" step="0.01" min="0" value={wkPieceDef} onChange={(e) => setWkPieceDef(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="OT Mult.">
              <input type="number" step="0.1" min="1" max="4" value={wkOtMult} onChange={(e) => setWkOtMult(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <FieldLabel label="Annual Leave (d/yr)">
              <input type="number" step="0.5" min="0" max="120" value={wkAnnEnt} onChange={(e) => setWkAnnEnt(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Sick Leave (d/yr)">
              <input type="number" step="0.5" min="0" max="120" value={wkSickEnt} onChange={(e) => setWkSickEnt(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Payment Method">
              <select value={wkPayMethod} onChange={(e) => setWkPayMethod(e.target.value as PaymentMethod)} className={inputCls}>
                {Object.entries(PAY_METHOD_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Masked Acct / Mobile Ref">
              <input maxLength={60} value={wkAcctRef} onChange={(e) => setWkAcctRef(e.target.value)} className={inputCls} placeholder="Bank ••••4821" />
            </FieldLabel>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Phone">
              <input maxLength={40} value={wkPhone} onChange={(e) => setWkPhone(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Emergency Contact">
              <input maxLength={100} value={wkEmergency} onChange={(e) => setWkEmergency(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>

          <FieldLabel label="Certifications & Licenses">
            <input maxLength={180} value={wkCerts} onChange={(e) => setWkCerts(e.target.value)} className={inputCls} placeholder="Pesticide Applicator, CDL Class A, First Aid" />
          </FieldLabel>

          <FieldLabel label="HR Notes">
            <textarea rows={2} maxLength={300} value={wkNotes} onChange={(e) => setWkNotes(e.target.value)} className={inputCls} />
          </FieldLabel>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setWorkerOpen(false)} className={btnSecondaryCls}>
              Cancel
            </button>
            <button type="submit" className={btnPrimaryCls}>
              {editingWorker ? 'Save worker' : 'Add worker'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Worker Profile Drawer/Modal */}
      <Modal
        open={Boolean(viewingWorker)}
        title={viewingWorker ? viewingWorker.fullName : ''}
        subtitle={viewingWorker ? `${viewingWorker.employeeCode} · ${viewingWorker.role}` : undefined}
        onClose={() => setViewingWorker(null)}
        maxWidth="max-w-lg"
      >
        {viewingWorker ? (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-[#7A887E]">Department</div>
                <div className="font-medium text-[#141D17] mt-0.5">{DEPT_LABELS[viewingWorker.department]}</div>
              </div>
              <div>
                <div className="text-[#7A887E]">Employment Type</div>
                <div className="font-medium text-[#141D17] mt-0.5">{EMP_TYPE_LABELS[viewingWorker.employmentType]}</div>
              </div>
              <div>
                <div className="text-[#7A887E]">Hire Date</div>
                <div className="font-mono text-[#141D17] mt-0.5">{viewingWorker.hireDate || '—'}</div>
              </div>
              <div>
                <div className="text-[#7A887E]">Pay Method</div>
                <div className="text-[#141D17] mt-0.5">
                  {PAY_METHOD_LABELS[viewingWorker.paymentMethod]} {viewingWorker.paymentAccountRef ? `(${viewingWorker.paymentAccountRef})` : ''}
                </div>
              </div>
              <div>
                <div className="text-[#7A887E]">Phone</div>
                <div className="text-[#141D17] mt-0.5">{viewingWorker.phone || '—'}</div>
              </div>
              <div>
                <div className="text-[#7A887E]">Emergency Contact</div>
                <div className="text-[#141D17] mt-0.5">{viewingWorker.emergencyContact || '—'}</div>
              </div>
            </div>
            <div className="p-3 glass-subtle rounded-xl">
              <div className="text-[#7A887E]">Certifications</div>
              <div className="text-[#141D17] mt-0.5">{viewingWorker.certifications || 'None listed'}</div>
            </div>
            {viewingWorker.notes ? (
              <div className="p-3 glass-subtle rounded-xl">
                <div className="text-[#7A887E]">Notes</div>
                <div className="text-[#141D17] mt-0.5">{viewingWorker.notes}</div>
              </div>
            ) : null}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  const wk = viewingWorker;
                  setViewingWorker(null);
                  openEditWorker(wk);
                }}
                className={btnPrimaryCls}
              >
                Edit profile
              </button>
              <button type="button" onClick={() => setViewingWorker(null)} className={btnSecondaryCls}>
                Close
              </button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Leave Request Modal */}
      <Modal open={leaveOpen} title="Submit Leave Request" onClose={() => setLeaveOpen(false)}>
        {data.workers.length === 0 ? (
          <div className="py-6 text-center space-y-3">
            <p className="text-xs text-[#516056]">
              Add at least one worker in Crew &amp; HR before submitting leave requests.
            </p>
            <button
              type="button"
              onClick={() => {
                setLeaveOpen(false);
                openNewWorker();
              }}
              className={btnPrimaryCls}
            >
              Add worker
            </button>
          </div>
        ) : (
          <form onSubmit={handleSaveLeave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FieldLabel label="Employee">
                <select required value={lvWorkerId} onChange={(e) => setLvWorkerId(e.target.value)} className={inputCls}>
                  {data.workers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.fullName} ({w.employeeCode})
                    </option>
                  ))}
                </select>
              </FieldLabel>
              <FieldLabel label="Leave Type">
                <select
                  value={lvType}
                  onChange={(e) => {
                    const next = e.target.value as LeaveType;
                    setLvType(next);
                    setLvPaid(next !== 'unpaid');
                  }}
                  className={inputCls}
                >
                  {Object.entries(LEAVE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </FieldLabel>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <FieldLabel label="Start Date">
                <input
                  required
                  type="date"
                  value={lvStart}
                  onChange={(e) => {
                    const v = e.target.value;
                    setLvStart(v);
                    setLvDays(String(calcDaysInclusive(v, lvEnd)));
                  }}
                  className={inputCls}
                />
              </FieldLabel>
              <FieldLabel label="End Date">
                <input
                  required
                  type="date"
                  value={lvEnd}
                  onChange={(e) => {
                    const v = e.target.value;
                    setLvEnd(v);
                    setLvDays(String(calcDaysInclusive(lvStart, v)));
                  }}
                  className={inputCls}
                />
              </FieldLabel>
              <FieldLabel label="Days Count">
                <input
                  required
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="365"
                  value={lvDays}
                  onChange={(e) => setLvDays(e.target.value)}
                  className={inputCls}
                />
              </FieldLabel>
            </div>

            {selectedLeaveWorker && selectedLeaveBal ? (
              <div className="p-2.5 rounded-xl glass-subtle text-[11px] text-[#516056] flex flex-wrap justify-between gap-2">
                <span>
                  Annual left: <strong className="text-[#1E5C3A]">{selectedLeaveWorker.annualLeaveEntitlement - selectedLeaveBal.annualUsed}d</strong>
                </span>
                <span>
                  Sick left: <strong className="text-[#1D5B79]">{selectedLeaveWorker.sickLeaveEntitlement - selectedLeaveBal.sickUsed}d</strong>
                </span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#141D17] font-medium">
                  <input type="checkbox" checked={lvPaid} onChange={(e) => setLvPaid(e.target.checked)} />
                  Paid leave
                </label>
              </div>
            ) : null}

            <FieldLabel label="Reason">
              <input required maxLength={240} value={lvReason} onChange={(e) => setLvReason(e.target.value)} className={inputCls} placeholder="Scheduled rest, medical recovery..." />
            </FieldLabel>
            <FieldLabel label="Handover / Coverage Notes">
              <textarea rows={2} maxLength={240} value={lvNotes} onChange={(e) => setLvNotes(e.target.value)} className={inputCls} />
            </FieldLabel>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setLeaveOpen(false)} className={btnSecondaryCls}>
                Cancel
              </button>
              <button type="submit" className={btnPrimaryCls}>
                Submit request
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Payroll Run Create/Edit Modal */}
      <Modal
        open={payOpen}
        title={editingRun ? `Edit Payroll — ${editingRun.workerName}` : 'Generate Worker Payroll Entry'}
        subtitle="Pull live hours, piece-rate output & paid leave, then adjust deductions before approving."
        onClose={() => setPayOpen(false)}
        maxWidth="max-w-2xl"
      >
        {!editingRun && data.workers.length === 0 ? (
          <div className="py-6 text-center space-y-3">
            <p className="text-xs text-[#516056]">
              Add workers in Crew &amp; HR first so payroll links cleanly to employee profiles and leave records.
            </p>
            <button
              type="button"
              onClick={() => {
                setPayOpen(false);
                openNewWorker();
              }}
              className={btnPrimaryCls}
            >
              Add worker
            </button>
          </div>
        ) : (
          <form onSubmit={handleSavePayroll} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <FieldLabel label="Run Code">
                <input required disabled={Boolean(editingRun)} maxLength={32} value={prRunCode} onChange={(e) => setPrRunCode(e.target.value)} className={`${inputCls} disabled:bg-[#F1F5F1]`} />
              </FieldLabel>
              <FieldLabel label="Period Start">
                <input required type="date" value={prStart} onChange={(e) => setPrStart(e.target.value)} className={inputCls} />
              </FieldLabel>
              <FieldLabel label="Period End">
                <input required type="date" value={prEnd} onChange={(e) => setPrEnd(e.target.value)} className={inputCls} />
              </FieldLabel>
              <FieldLabel label="Pay Date">
                <input required type="date" value={prPayDate} onChange={(e) => setPrPayDate(e.target.value)} className={inputCls} />
              </FieldLabel>
            </div>

            {!editingRun ? (
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex-1 min-w-[200px]">
                  <FieldLabel label="Employee">
                    <select
                      required
                      value={prWorkerId}
                      onChange={(e) => {
                        setPrWorkerId(e.target.value);
                        const wk = data.workers.find((w) => w.id === e.target.value);
                        if (wk) applyWorkerDefaultsToPayroll(wk, prStart, prEnd);
                      }}
                      className={inputCls}
                    >
                      {data.workers.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.fullName} — {DEPT_LABELS[w.department]} ({w.payFrequency})
                        </option>
                      ))}
                    </select>
                  </FieldLabel>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const wk = data.workers.find((w) => w.id === prWorkerId);
                    if (wk) applyWorkerDefaultsToPayroll(wk, prStart, prEnd);
                  }}
                  className={btnSecondaryCls}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Pull from logs &amp; leave
                </button>
              </div>
            ) : null}

            <div className="p-4 glass-subtle rounded-xl space-y-3">
              <div className="text-xs font-semibold text-[#1E5C3A]">Earnings ({currency})</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <FieldLabel label="Base Salary">
                  <input type="number" step="0.01" min="0" value={prBasePay} onChange={(e) => setPrBasePay(e.target.value)} className={inputCls} />
                </FieldLabel>
                <FieldLabel label="Hourly Pay">
                  <input type="number" step="0.01" min="0" value={prHourlyPay} onChange={(e) => setPrHourlyPay(e.target.value)} className={inputCls} />
                </FieldLabel>
                <FieldLabel label="Overtime Pay">
                  <input type="number" step="0.01" min="0" value={prOtPay} onChange={(e) => setPrOtPay(e.target.value)} className={inputCls} />
                </FieldLabel>
                <FieldLabel label="Piece-Rate Pay">
                  <input type="number" step="0.01" min="0" value={prPiecePay} onChange={(e) => setPrPiecePay(e.target.value)} className={inputCls} />
                </FieldLabel>
                <FieldLabel label="Paid Leave Pay">
                  <input type="number" step="0.01" min="0" value={prLeavePay} onChange={(e) => setPrLeavePay(e.target.value)} className={inputCls} />
                </FieldLabel>
                <FieldLabel label="Bonus / Allowance">
                  <input type="number" step="0.01" min="0" value={prBonus} onChange={(e) => setPrBonus(e.target.value)} className={inputCls} />
                </FieldLabel>
              </div>
              <div className="grid grid-cols-3 gap-3 text-[11px]">
                <FieldLabel label="Reg Hrs">
                  <input type="number" step="0.5" min="0" value={prRegHrs} onChange={(e) => setPrRegHrs(e.target.value)} className={`${inputCls} py-1 text-xs`} />
                </FieldLabel>
                <FieldLabel label="OT Hrs">
                  <input type="number" step="0.5" min="0" value={prOtHrs} onChange={(e) => setPrOtHrs(e.target.value)} className={`${inputCls} py-1 text-xs`} />
                </FieldLabel>
                <FieldLabel label="Piece Units">
                  <input type="number" step="1" min="0" value={prPieceUnits} onChange={(e) => setPrPieceUnits(e.target.value)} className={`${inputCls} py-1 text-xs`} />
                </FieldLabel>
              </div>
            </div>

            <div className="p-4 bg-[#FFFBEB]/60 rounded-lg border border-[#FEDF89]/60 space-y-3">
              <div className="text-xs font-semibold text-[#B42318]">Statutory &amp; Other Deductions ({currency})</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <FieldLabel label="Income Tax">
                  <input type="number" step="0.01" min="0" value={prTax} onChange={(e) => setPrTax(e.target.value)} className={inputCls} />
                </FieldLabel>
                <FieldLabel label="Social Security">
                  <input type="number" step="0.01" min="0" value={prSS} onChange={(e) => setPrSS(e.target.value)} className={inputCls} />
                </FieldLabel>
                <FieldLabel label="Advance Recovery">
                  <input type="number" step="0.01" min="0" value={prAdvance} onChange={(e) => setPrAdvance(e.target.value)} className={inputCls} />
                </FieldLabel>
                <FieldLabel label="Other Deduction">
                  <input type="number" step="0.01" min="0" value={prOtherDed} onChange={(e) => setPrOtherDed(e.target.value)} className={inputCls} />
                </FieldLabel>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FieldLabel label="Payment Method">
                <select value={prMethod} onChange={(e) => setPrMethod(e.target.value as PaymentMethod)} className={inputCls}>
                  {Object.entries(PAY_METHOD_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </FieldLabel>
              <FieldLabel label="Payment Reference (optional)">
                <input maxLength={80} value={prRef} onChange={(e) => setPrRef(e.target.value)} className={inputCls} placeholder="ACH-2612-004" />
              </FieldLabel>
            </div>

            <div className="p-3 rounded-xl bg-[#1E5C3A]/10 border border-[#1E5C3A]/20 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span>Gross: <strong className="font-mono text-[#141D17]">{formatCurrency(payrollCalc.gross, currency)}</strong></span>
              <span>Deductions: <strong className="font-mono text-[#B42318]">-{formatCurrency(payrollCalc.totalDed, currency)}</strong></span>
              <span className="text-sm font-bold font-mono text-[#1E5C3A]">
                Net Pay: {formatCurrency(payrollCalc.net, currency)}
              </span>
            </div>

            <FieldLabel label="Notes">
              <input maxLength={240} value={prNotes} onChange={(e) => setPrNotes(e.target.value)} className={inputCls} />
            </FieldLabel>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPayOpen(false)} className={btnSecondaryCls}>
                Cancel
              </button>
              <button type="submit" className={btnPrimaryCls}>
                {editingRun ? 'Save draft' : 'Create draft payslip'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Printable Payslip Modal */}
      <Modal
        open={Boolean(previewRun)}
        title="Employee Payslip"
        subtitle={previewRun ? `${previewRun.runCode} · ${previewRun.workerName}` : undefined}
        onClose={() => setPreviewRun(null)}
        maxWidth="max-w-xl"
      >
        {previewRun ? (
          <div className="space-y-4">
            <div id="payslip-printable" className="space-y-4 text-xs p-2">
              <div className="flex items-start justify-between gap-4 border-b border-[#E7ECE7] pb-3">
                <div>
                  <div className="font-display font-bold text-lg text-[#141D17]">{farmName}</div>
                  <div className="text-[#516056]">Official Employee Earnings Statement</div>
                </div>
                <div className="text-right font-mono tabular-nums text-[#516056]">
                  <div className="font-semibold text-[#141D17]">{previewRun.runCode}</div>
                  <div>Pay Date: {previewRun.payDate}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-[#7A887E]">Employee</div>
                  <div className="font-semibold text-[#141D17]">{previewRun.workerName}</div>
                </div>
                <div>
                  <div className="text-[#7A887E]">Department</div>
                  <div className="text-[#141D17]">{DEPT_LABELS[previewRun.department]}</div>
                </div>
                <div>
                  <div className="text-[#7A887E]">Pay Period</div>
                  <div className="font-mono text-[#141D17]">{previewRun.periodStart} to {previewRun.periodEnd}</div>
                </div>
                <div>
                  <div className="text-[#7A887E]">Disbursement</div>
                  <div className="text-[#141D17]">
                    {PAY_METHOD_LABELS[previewRun.paymentMethod]} {previewRun.paymentRef ? `(${previewRun.paymentRef})` : ''}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="border border-white/70 rounded-xl overflow-hidden bg-white/35 divide-y divide-black/[0.06]">
                  <div className="px-3 py-2 bg-white/50 font-semibold text-[#141D17]">Earnings</div>
                  <div className="px-3 py-1.5 flex justify-between"><span>Base Salary</span><span className="font-mono">{formatCurrency(previewRun.basePay, currency)}</span></div>
                  <div className="px-3 py-1.5 flex justify-between"><span>Hourly ({previewRun.regularHours}h)</span><span className="font-mono">{formatCurrency(previewRun.hourlyPay, currency)}</span></div>
                  <div className="px-3 py-1.5 flex justify-between"><span>Overtime ({previewRun.overtimeHours}h)</span><span className="font-mono">{formatCurrency(previewRun.overtimePay, currency)}</span></div>
                  <div className="px-3 py-1.5 flex justify-between"><span>Piece-Rate ({previewRun.pieceUnits} u)</span><span className="font-mono">{formatCurrency(previewRun.piecePay, currency)}</span></div>
                  <div className="px-3 py-1.5 flex justify-between"><span>Paid Leave</span><span className="font-mono">{formatCurrency(previewRun.paidLeavePay, currency)}</span></div>
                  <div className="px-3 py-1.5 flex justify-between"><span>Bonus</span><span className="font-mono">{formatCurrency(previewRun.bonus, currency)}</span></div>
                  <div className="px-3 py-2 flex justify-between font-semibold bg-[#1E5C3A]/10 text-[#1E5C3A]">
                    <span>Gross Pay</span><span className="font-mono">{formatCurrency(previewRun.grossPay, currency)}</span>
                  </div>
                </div>

                <div className="border border-white/70 rounded-xl overflow-hidden bg-white/35 divide-y divide-black/[0.06]">
                  <div className="px-3 py-2 bg-white/50 font-semibold text-[#141D17]">Deductions</div>
                  <div className="px-3 py-1.5 flex justify-between"><span>Income Tax</span><span className="font-mono">{formatCurrency(previewRun.taxDeduction, currency)}</span></div>
                  <div className="px-3 py-1.5 flex justify-between"><span>Social Security</span><span className="font-mono">{formatCurrency(previewRun.socialSecurityDeduction, currency)}</span></div>
                  <div className="px-3 py-1.5 flex justify-between"><span>Advance Recovery</span><span className="font-mono">{formatCurrency(previewRun.advanceDeduction, currency)}</span></div>
                  <div className="px-3 py-1.5 flex justify-between"><span>Other Deductions</span><span className="font-mono">{formatCurrency(previewRun.otherDeduction, currency)}</span></div>
                  <div className="px-3 py-2 flex justify-between font-semibold bg-[#B42318]/10 text-[#B42318]">
                    <span>Total Deductions</span>
                    <span className="font-mono">
                      {formatCurrency(
                        previewRun.taxDeduction +
                          previewRun.socialSecurityDeduction +
                          previewRun.advanceDeduction +
                          previewRun.otherDeduction,
                        currency
                      )}
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-3.5 bg-[#1E5C3A]/10 border border-[#1E5C3A]/20 rounded-xl flex items-center justify-between">
                <span className="font-semibold text-sm text-[#141D17]">Net Disbursed Pay</span>
                <span className="font-mono font-bold text-lg text-[#1E5C3A]">
                  {formatCurrency(previewRun.netPay, currency)}
                </span>
              </div>

              {previewRun.notes ? (
                <div className="text-[#516056]">Notes: {previewRun.notes}</div>
              ) : null}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E7ECE7] no-print">
              <button type="button" onClick={() => window.print()} className={btnPrimaryCls}>
                <Printer className="w-3.5 h-3.5" />
                Print / Save PDF
              </button>
              <button type="button" onClick={() => setPreviewRun(null)} className={btnSecondaryCls}>
                Close
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
