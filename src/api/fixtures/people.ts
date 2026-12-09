import type { Person } from '../types';

const ago = (h: number) => new Date(Date.now() - h * 3600e3).toISOString();
const p = (id: string, en: string, ar: string, email: string, ten: string, tar: string, teamId: string, roles: Person['roles'], extra: Partial<Person> = {}): Person =>
  ({ id, name: { en, ar }, email, title: { en: ten, ar: tar }, teamId, roles, status: 'active', source: 'idp', lastSeen: ago(Math.random() * 72), ...extra });

/** The signed-in demo people. Noura is the default (admin); the role switcher picks others. */
export const PEOPLE: Person[] = [
  p('p_noura', 'Noura Alharbi', 'نورة الحربي', 'noura@riyadhfinance.sa', 'Head of IT governance', 'رئيسة حوكمة تقنية المعلومات', 't_it', ['admin'], { deputyId: 'p_omar' }),
  p('p_omar', 'Omar Alqahtani', 'عمر القحطاني', 'omar@riyadhfinance.sa', 'Platform lead', 'قائد المنصة', 't_it', ['admin', 'builder', 'team_admin']),
  p('p_sara', 'Sara Alotaibi', 'سارة العتيبي', 'sara@riyadhfinance.sa', 'Finance director', 'مديرة المالية', 't_fin', ['team_admin'], { deputyId: 'p_yousef' }),
  p('p_faisal', 'Faisal Alshehri', 'فيصل الشهري', 'faisal@riyadhfinance.sa', 'AP specialist', 'أخصائي حسابات دائنة', 't_fin', [], { managerId: 'p_sara' }),
  p('p_lama', 'Lama Aldosari', 'لمى الدوسري', 'lama@riyadhfinance.sa', 'Finance analyst', 'محللة مالية', 't_fin', ['builder'], { managerId: 'p_sara' }),
  p('p_yousef', 'Yousef Alghamdi', 'يوسف الغامدي', 'yousef@riyadhfinance.sa', 'Treasury manager', 'مدير الخزينة', 't_fin', [], { managerId: 'p_sara' }),
  p('p_hind', 'Hind Alzahrani', 'هند الزهراني', 'hind@riyadhfinance.sa', 'Controller', 'المراقبة المالية', 't_fin', [], { managerId: 'p_sara' }),
  p('p_khalid', 'Khalid Almutairi', 'خالد المطيري', 'khalid@riyadhfinance.sa', 'Operations director', 'مدير العمليات', 't_ops', ['team_admin']),
  p('p_maha', 'Maha Alsubaie', 'مها السبيعي', 'maha@riyadhfinance.sa', 'Service desk lead', 'قائدة مكتب الخدمة', 't_ops', [], { managerId: 'p_khalid' }),
  p('p_turki', 'Turki Alanazi', 'تركي العنزي', 'turki@riyadhfinance.sa', 'Automation engineer', 'مهندس أتمتة', 't_ops', ['builder'], { managerId: 'p_khalid' }),
  p('p_abeer', 'Abeer Alrashid', 'عبير الراشد', 'abeer@riyadhfinance.sa', 'Fleet coordinator', 'منسقة الأسطول', 't_ops', [], { managerId: 'p_khalid', status: 'invited', lastSeen: undefined }),
  p('p_reem', 'Reem Alshammari', 'ريم الشمري', 'reem@riyadhfinance.sa', 'People director', 'مديرة الموارد البشرية', 't_ppl', ['team_admin']),
  p('p_nasser', 'Nasser Albalawi', 'ناصر البلوي', 'nasser@riyadhfinance.sa', 'HR systems analyst', 'محلل أنظمة الموارد البشرية', 't_ppl', ['builder'], { managerId: 'p_reem' }),
  p('p_dana', 'Dana Aljuhani', 'دانة الجهني', 'dana@riyadhfinance.sa', 'Payroll officer', 'مسؤولة الرواتب', 't_ppl', [], { managerId: 'p_reem', status: 'suspended' }),
  p('p_bader', 'Bader Alyami', 'بدر اليامي', 'bader@riyadhfinance.sa', 'Systems engineer', 'مهندس أنظمة', 't_it', [], { managerId: 'p_omar' }),
  p('p_huda', 'Huda Alkhaldi', 'هدى الخالدي', 'huda@riyadhfinance.sa', 'Internal auditor', 'مدققة داخلية', 't_legal', ['auditor']),
  p('p_mansour', 'Mansour Alharthi', 'منصور الحارثي', 'mansour@riyadhfinance.sa', 'Legal counsel', 'مستشار قانوني', 't_legal', [], { source: 'manual', status: 'deprovisioned', lastSeen: ago(900) }),
  p('p_fde_ali', 'Ali Hassan', 'علي حسن', 'ali@auton.ai', 'Forward deployed engineer', 'مهندس ميداني', 't_it', ['fde'], { source: 'manual' }),
];

export const byId = <T extends { id: string }>(list: T[]) => (id?: string) => list.find((x) => x.id === id);
export const person = byId(PEOPLE);
