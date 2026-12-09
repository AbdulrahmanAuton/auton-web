import type {
  AskAgent, Brief, Cover, Decision, HistoryRec, Notice, OwnedAgent, PassedItem, Prefs, WorkRun,
} from './types';

/** Work area fixtures, bilingual and written by meaning. Times are relative to load so the groups
 *  (Today, Yesterday, Earlier this week) stay true whenever the console opens. */

const H = 3600e3;
const NOW = Date.now();
const SOD = (() => { const d = new Date(NOW); d.setHours(0, 0, 0, 0); return d.getTime(); })();
const iso = (ms: number) => new Date(ms).toISOString();
export const inH = (h: number) => iso(NOW + h * H);
export const ago = (h: number) => iso(NOW - h * H);
/** Today, minutes ago, never before midnight. */
const today = (mins: number) => iso(Math.max(SOD + 5 * 60e3, NOW - mins * 60e3));
const yesterday = (hour: number) => iso(SOD - 24 * H + hour * H);
const daysAgo = (days: number, hour: number) => iso(SOD - days * 24 * H + hour * H);

const MODEL = { en: 'Allam 2, Riyadh region', ar: 'علّام 2، منطقة الرياض' };
const MODEL_EXT = { en: 'Vendor model, Jeddah region', ar: 'نموذج المورد، منطقة جدة' };
const SCHEDULE = { en: 'Started by schedule, every weekday 08:00 Riyadh', ar: 'بدأ حسب الجدول، كل يوم عمل الساعة 08:00 بتوقيت الرياض' };
const EVENT_INV = { en: 'Started by event: a supplier invoice arrived in SAP', ar: 'بدأ بحدث: وصلت فاتورة مورد إلى SAP' };
const UNDO_24 = { available: true, text: { en: 'Can be undone for 24 hours: reverses the payment instruction before the bank cut-off.', ar: 'يمكن التراجع خلال 24 ساعة: يُلغى أمر الدفع قبل موعد إقفال البنك.' }, window: { en: '24 hours', ar: '24 ساعة' } };
const UNDO_NO = { available: false, text: { en: "Can't be undone after the bank releases the payment.", ar: 'لا يمكن التراجع بعد أن يُطلق البنك الدفعة.' } };
const PAY_RULE = { en: 'Payments rule', ar: 'قاعدة المدفوعات' };
const ONE = { en: 'One approver up to SAR 50,000.00', ar: 'معتمد واحد حتى 50,000.00 ر.س' };
const TWO = { en: 'Two approvers above SAR 50,000.00', ar: 'معتمدان فوق 50,000.00 ر.س' };
const SENT = (ch: ('teams' | 'email' | 'slack')[], mins = 40) => [{ channel: 'auton' as const, state: 'delivered' as const, at: today(mins) }, ...ch.map((c) => ({ channel: c, state: 'delivered' as const, at: today(mins) }))];

const base = (o: Partial<Decision> & Pick<Decision, 'id' | 'approverId' | 'agentId' | 'title' | 'risk' | 'dueAt' | 'receivedAt'>): Decision => ({
  runId: `run_${o.id.slice(2)}`, actionKey: 'act', cost: 1.2, status: 'waiting', changes: [], why: SCHEDULE,
  evidence: [], uncertainty: [], confidence: { level: 'high', basis: { en: 'All cited sources agree.', ar: 'تتفق جميع المصادر المستشهد بها.' } },
  runAsId: o.approverId, model: MODEL, undo: UNDO_24, policy: { rule: PAY_RULE, level: ONE }, impactLines: [], delivery: SENT(['teams']),
  ...o,
});

/* Faisal (AP specialist) and Sara (finance director, approver and agent owner). */
export const DECISIONS: Decision[] = [
  base({
    id: 'd_4471', approverId: 'p_faisal', agentId: 'a_invoice', actionKey: 'pay', title: { en: 'Pay invoice INV-4471 to Gulf Steel', ar: 'سداد الفاتورة INV-4471 لشركة الخليج للحديد' },
    summary: { en: 'Matches PO-8812 and the goods receipt', ar: 'تطابق أمر الشراء PO-8812 وإيصال الاستلام' },
    risk: 'medium', dueAt: inH(1.5), receivedAt: today(35), unread: true, impact: 48250, cost: 3.4, requesterId: 'p_lama',
    changes: [
      { en: 'Sends SAR 48,250.00 to Gulf Steel from the operating account at SNB.', ar: 'يحوّل 48,250.00 ر.س إلى شركة الخليج للحديد من الحساب التشغيلي لدى البنك الأهلي.' },
      { en: 'Marks INV-4471 as paid in SAP.', ar: 'يُعلِّم الفاتورة INV-4471 مسددة في SAP.' },
    ],
    diff: { title: { en: 'Invoice INV-4471 in SAP', ar: 'الفاتورة INV-4471 في SAP' }, fields: [{ key: 'status', label: { en: 'Status', ar: 'الحالة' } }, { key: 'paid', label: { en: 'Paid on', ar: 'تاريخ السداد' } }], before: { status: { en: 'Open', ar: 'مفتوحة' }, paid: { en: 'Not paid', ar: 'لم تُسدَّد' } }, after: { status: { en: 'Paid', ar: 'مسددة' }, paid: { en: '9 Dec 2026', ar: '9 ديسمبر 2026' } } },
    why: EVENT_INV,
    evidence: [
      { id: 'e1', source: { en: 'SAP, invoice INV-4471, line 1 to 3', ar: 'SAP، الفاتورة INV-4471، البنود 1 إلى 3' }, passage: { en: 'Steel rebar 16 mm, 25 t at SAR 1,930.00 per t. Total SAR 48,250.00 with VAT.', ar: 'حديد تسليح 16 مم، 25 طنًا بسعر 1,930.00 ر.س للطن. الإجمالي 48,250.00 ر.س شامل الضريبة.' }, syncedAt: ago(0.25) },
      { id: 'e2', source: { en: 'SAP, purchase order PO-8812', ar: 'SAP، أمر الشراء PO-8812' }, passage: { en: 'Ordered 25 t, approved by Sara Alotaibi on 2 Dec.', ar: 'الكمية المطلوبة 25 طنًا، اعتمدتها سارة العتيبي في 2 ديسمبر.' }, syncedAt: ago(0.25) },
      { id: 'e3', source: { en: 'Goods receipt GR-30017, warehouse 2', ar: 'إيصال الاستلام GR-30017، المستودع 2' }, passage: { en: 'Received 25 t on 6 Dec, signed by Bader Alyami.', ar: 'استُلمت 25 طنًا في 6 ديسمبر بتوقيع بدر اليامي.' }, syncedAt: ago(26), stale: true },
    ],
    uncertainty: [
      { en: 'The goods receipt synced 26 hours ago, past its 24 hour freshness target.', ar: 'آخر مزامنة لإيصال الاستلام قبل 26 ساعة، أي بعد هدف التحديث البالغ 24 ساعة.' },
      { en: 'Gulf Steel changed its bank branch on 2 Dec; the IBAN is unchanged.', ar: 'غيّرت شركة الخليج للحديد فرعها البنكي في 2 ديسمبر، ولم يتغير رقم الآيبان.' },
    ],
    confidence: { level: 'medium', basis: { en: '3 of 3 sources agree, 1 is past its freshness target.', ar: 'تتفق المصادر الثلاثة، وأحدها تجاوز هدف التحديث.' } },
    verifier: { findings: 1, text: { en: 'Checked by the verifier: 1 finding, the stale goods receipt.', ar: 'راجعه المدقق: ملاحظة واحدة هي إيصال الاستلام غير المحدث.' } },
    editable: [{ key: 'amount', label: { en: 'Amount', ar: 'المبلغ' }, kind: 'money', value: 48250 }, { key: 'date', label: { en: 'Payment date', ar: 'تاريخ الدفع' }, kind: 'date', value: '2026-12-09' }],
    impactLines: [{ kind: 'money', count: 48250, amount: 48250, text: { en: 'leaves the operating account', ar: 'تخرج من الحساب التشغيلي' }, direction: 'affected' }, { kind: 'connections', count: 2, direction: 'affected' }],
    delivery: [{ channel: 'auton', state: 'delivered', at: today(35) }, { channel: 'teams', state: 'failed', at: today(35) }, { channel: 'email', state: 'fallback', at: today(33) }],
  }),
  base({
    id: 'd_cn981', approverId: 'p_faisal', agentId: 'a_invoice', actionKey: 'credit', title: { en: 'Post credit note CN-0981 to Al Noor Trading', ar: 'ترحيل إشعار دائن CN-0981 لمؤسسة النور التجارية' },
    summary: { en: 'Late delivery, 2.5% under the contract', ar: 'تأخر التسليم، خصم 2.5% وفق العقد' },
    risk: 'low', dueAt: inH(6), receivedAt: today(70), unread: true, impact: 1250, cost: 0.84,
    changes: [{ en: 'Posts a credit note of SAR 1,250.00 against INV-2291 in SAP.', ar: 'يُرحّل إشعارًا دائنًا بقيمة 1,250.00 ر.س على الفاتورة INV-2291 في SAP.' }],
    evidence: [
      { id: 'e1', source: { en: 'Vendor contract 2025.pdf, clause 7.2', ar: 'عقد المورد 2025.pdf، البند 7.2' }, passage: { en: 'Deliveries after 30 days are reduced by 2.5% per invoice.', ar: 'يُخصم 2.5% من كل فاتورة إذا تجاوز التسليم 30 يومًا.' }, syncedAt: ago(30) },
      { id: 'e2', source: { en: 'SAP, invoice INV-2291', ar: 'SAP، الفاتورة INV-2291' }, passage: { en: 'Delivered 2 Dec, 32 days after the order.', ar: 'سُلّمت في 2 ديسمبر بعد 32 يومًا من الطلب.' }, syncedAt: ago(0.4) },
    ],
    undo: { available: true, text: { en: 'Can be undone for 7 days: reverses the credit note in SAP.', ar: 'يمكن التراجع خلال 7 أيام: يُعكس الإشعار الدائن في SAP.' }, window: { en: '7 days', ar: '7 أيام' } },
    policy: { rule: { en: 'Credit notes rule', ar: 'قاعدة الإشعارات الدائنة' }, level: { en: 'One approver, may be decided from Teams', ar: 'معتمد واحد، ويمكن البت من Teams' } },
    impactLines: [{ kind: 'money', count: 1250, amount: 1250, text: { en: 'credited to Al Noor Trading', ar: 'تُقيَّد لصالح مؤسسة النور التجارية' } }],
  }),
  base({
    id: 'd_cn982', approverId: 'p_faisal', agentId: 'a_invoice', actionKey: 'credit', title: { en: 'Post credit note CN-0982 to Al Noor Trading', ar: 'ترحيل إشعار دائن CN-0982 لمؤسسة النور التجارية' },
    summary: { en: 'Late delivery, 2.5% under the contract', ar: 'تأخر التسليم، خصم 2.5% وفق العقد' },
    risk: 'low', dueAt: inH(6), receivedAt: today(72), impact: 310, cost: 0.62,
    changes: [{ en: 'Posts a credit note of SAR 310.00 against INV-2304 in SAP.', ar: 'يُرحّل إشعارًا دائنًا بقيمة 310.00 ر.س على الفاتورة INV-2304 في SAP.' }],
    evidence: [{ id: 'e1', source: { en: 'Vendor contract 2025.pdf, clause 7.2', ar: 'عقد المورد 2025.pdf، البند 7.2' }, passage: { en: 'Deliveries after 30 days are reduced by 2.5% per invoice.', ar: 'يُخصم 2.5% من كل فاتورة إذا تجاوز التسليم 30 يومًا.' }, syncedAt: ago(30) }],
    undo: { available: true, text: { en: 'Can be undone for 7 days: reverses the credit note in SAP.', ar: 'يمكن التراجع خلال 7 أيام: يُعكس الإشعار الدائن في SAP.' }, window: { en: '7 days', ar: '7 أيام' } },
    policy: { rule: { en: 'Credit notes rule', ar: 'قاعدة الإشعارات الدائنة' }, level: { en: 'One approver, may be decided from Teams', ar: 'معتمد واحد، ويمكن البت من Teams' } },
    impactLines: [{ kind: 'money', count: 310, amount: 310, text: { en: 'credited to Al Noor Trading', ar: 'تُقيَّد لصالح مؤسسة النور التجارية' } }],
  }),
  // The same action for the same run sent twice: shown once (M2.8).
  base({
    id: 'd_cn982b', approverId: 'p_faisal', agentId: 'a_invoice', runId: 'run_cn982', actionKey: 'credit', title: { en: 'Post credit note CN-0982 to Al Noor Trading', ar: 'ترحيل إشعار دائن CN-0982 لمؤسسة النور التجارية' },
    risk: 'low', dueAt: inH(6), receivedAt: today(71), impact: 310, cost: 0.62,
  }),
  base({
    id: 'd_exp2291', approverId: 'p_faisal', agentId: 'a_expense', actionKey: 'flag', title: { en: 'Return expense claim EXP-2291 to Bader Alyami', ar: 'إعادة مطالبة المصروفات EXP-2291 إلى بدر اليامي' },
    summary: { en: 'Hotel above the Riyadh cap by SAR 420.00', ar: 'الفندق يتجاوز سقف الرياض بمبلغ 420.00 ر.س' },
    risk: 'low', dueAt: inH(26), receivedAt: today(110), impact: 420, cost: 0.21,
    changes: [{ en: 'Returns the claim to Bader with the policy line quoted. Nothing is paid.', ar: 'تُعاد المطالبة إلى بدر مع ذكر بند السياسة، ولا يُدفع أي مبلغ.' }],
    evidence: [{ id: 'e1', source: { en: 'Travel policy 2026, section 4.1', ar: 'سياسة السفر 2026، القسم 4.1' }, passage: { en: 'Hotels in Riyadh up to SAR 650.00 per night.', ar: 'الفنادق في الرياض حتى 650.00 ر.س لليلة.' }, syncedAt: ago(2) }],
    undo: { available: true, text: { en: 'Can be undone until Bader edits the claim.', ar: 'يمكن التراجع ما لم يعدّل بدر المطالبة.' }, window: { en: 'until edited', ar: 'حتى التعديل' } },
    policy: { rule: { en: 'Expenses rule', ar: 'قاعدة المصروفات' }, level: { en: 'One approver', ar: 'معتمد واحد' } },
    impactLines: [{ kind: 'people', count: 1, direction: 'affected' }],
  }),
  base({
    id: 'd_pb118f', approverId: 'p_faisal', requesterId: 'p_faisal', agentId: 'a_p2p', actionKey: 'batch', title: { en: 'Release payment batch PB-118, 20 payments', ar: 'إطلاق دفعة السداد PB-118، تضم 20 دفعة' },
    risk: 'high', dueAt: inH(5), receivedAt: today(140), impact: 412800, cost: 6.1, status: 'blocked', otherApproverId: 'p_sara',
    changes: [{ en: 'Sends 20 payments worth SAR 412,800.00 through the SNB bank API.', ar: 'يرسل 20 دفعة بقيمة 412,800.00 ر.س عبر واجهة البنك الأهلي.' }],
    evidence: [{ id: 'e1', source: { en: 'Payment proposal run 118', ar: 'مقترح السداد رقم 118' }, passage: { en: '20 suppliers, all invoices matched and due by 15 Dec.', ar: '20 موردًا، وجميع الفواتير مطابقة ومستحقة قبل 15 ديسمبر.' }, syncedAt: ago(1) }],
    undo: UNDO_NO, policy: { rule: PAY_RULE, level: TWO },
    impactLines: [{ kind: 'money', count: 412800, amount: 412800, text: { en: 'leaves the operating account', ar: 'تخرج من الحساب التشغيلي' } }],
  }),
  base({
    id: 'd_acc12', approverId: 'p_faisal', agentId: 'a_close', actionKey: 'accrual', deputyFor: 'p_hind', title: { en: 'Post December utilities accrual', ar: 'ترحيل استحقاق المرافق لشهر ديسمبر' },
    summary: { en: 'Based on the last three bills', ar: 'بناءً على آخر ثلاث فواتير' },
    risk: 'medium', dueAt: inH(20), receivedAt: yesterday(15), unread: true, impact: 86400, cost: 2.05,
    changes: [{ en: 'Posts a journal entry of SAR 86,400.00 to account 6110, reversed on 1 Jan.', ar: 'يُرحّل قيدًا بقيمة 86,400.00 ر.س على الحساب 6110، ويُعكس في 1 يناير.' }],
    evidence: [
      { id: 'e1', source: { en: 'Saudi Electricity bills, Sep to Nov', ar: 'فواتير الشركة السعودية للكهرباء، سبتمبر إلى نوفمبر' }, passage: { en: 'Average SAR 85,950.00 per month.', ar: 'المتوسط 85,950.00 ر.س شهريًا.' }, syncedAt: ago(20) },
    ],
    uncertainty: [{ en: 'December has two more working days than November.', ar: 'في ديسمبر يوما عمل أكثر من نوفمبر.' }],
    confidence: { level: 'medium', basis: { en: 'Estimate from 3 months of bills.', ar: 'تقدير من فواتير 3 أشهر.' } },
    undo: { available: true, text: { en: 'Can be undone until the period closes on 31 Dec.', ar: 'يمكن التراجع حتى إقفال الفترة في 31 ديسمبر.' }, window: { en: 'until 31 Dec', ar: 'حتى 31 ديسمبر' } },
    policy: { rule: { en: 'Journal entries rule', ar: 'قاعدة القيود' }, level: { en: 'One approver from Finance', ar: 'معتمد واحد من المالية' } },
    editable: [{ key: 'amount', label: { en: 'Amount', ar: 'المبلغ' }, kind: 'money', value: 86400 }],
    impactLines: [{ kind: 'money', count: 86400, amount: 86400, text: { en: 'accrued to utilities', ar: 'تُستحق على المرافق' } }],
    delivery: SENT(['email'], 900),
  }),
  base({
    id: 'd_8812', approverId: 'p_faisal', agentId: 'a_invoice', actionKey: 'match', title: { en: 'Match 41 invoices to PO-8812', ar: 'مطابقة 41 فاتورة مع أمر الشراء PO-8812' },
    risk: 'medium', dueAt: inH(28), receivedAt: yesterday(11), cost: 4.8, status: 'stale',
    stateText: { en: 'Invoice data changed at 10:02 after this was prepared.', ar: 'تغيّرت بيانات الفواتير الساعة 10:02 بعد إعداد الطلب.' },
    changes: [{ en: 'Links 41 invoices to PO-8812 and releases them for payment.', ar: 'يربط 41 فاتورة بأمر الشراء PO-8812 ويحررها للسداد.' }],
    evidence: [{ id: 'e1', source: { en: 'SAP, PO-8812 lines', ar: 'SAP، بنود أمر الشراء PO-8812' }, passage: { en: '41 lines open, SAR 211,400.00.', ar: '41 بندًا مفتوحًا بقيمة 211,400.00 ر.س.' }, syncedAt: ago(30), stale: true }],
    impactLines: [{ kind: 'money', count: 211400, amount: 211400, text: { en: 'released for payment', ar: 'تُحرر للسداد' } }],
  }),
  base({
    id: 'd_4502', approverId: 'p_faisal', agentId: 'a_invoice', actionKey: 'pay', title: { en: 'Pay invoice INV-4502 to Riyadh Cables', ar: 'سداد الفاتورة INV-4502 لشركة كابلات الرياض' },
    risk: 'medium', dueAt: inH(30), receivedAt: yesterday(9), impact: 22900, cost: 2.6, onSubmit: 'conflict',
    changes: [{ en: 'Sends SAR 22,900.00 to Riyadh Cables.', ar: 'يحوّل 22,900.00 ر.س إلى شركة كابلات الرياض.' }],
    evidence: [
      { id: 'e1', source: { en: 'SAP, invoice INV-4502', ar: 'SAP، الفاتورة INV-4502' }, passage: { en: 'Cable 4 core, 1,200 m. Total SAR 22,900.00. Supplier IBAN SA03 •••• •••• 4471.', ar: 'كابل رباعي، 1,200 متر. الإجمالي 22,900.00 ر.س. آيبان المورد SA03 •••• •••• 4471.' }, syncedAt: ago(1), masked: true },
      { id: 'e2', source: { en: 'Contracts library, Riyadh Cables 2026', ar: 'مكتبة العقود، كابلات الرياض 2026' }, status: 'no-access' },
      { id: 'e3', source: { en: 'Email from Riyadh Cables, 3 Dec', ar: 'بريد من كابلات الرياض، 3 ديسمبر' }, status: 'deleted' },
    ],
    uncertainty: [{ en: 'The price agreement is in a library you cannot open. Pass it to someone who can if you need it.', ar: 'اتفاقية الأسعار في مكتبة لا يمكنك فتحها. أحِل الطلب إلى من يستطيع إن احتجت إليها.' }],
    confidence: { level: 'low', basis: { en: '1 of 3 sources open to you; 1 deleted at source.', ar: 'مصدر واحد من 3 متاح لك، وحُذف مصدر من مصدره.' } },
    verifier: { findings: 2, text: { en: 'Checked by the verifier: 2 findings, a deleted source and a hidden one. Packet flagged as changed.', ar: 'راجعه المدقق: ملاحظتان، مصدر محذوف وآخر غير متاح. عُلِّم الطلب بأنه تغيّر.' } },
    impactLines: [{ kind: 'money', count: 22900, amount: 22900, text: { en: 'leaves the operating account', ar: 'تخرج من الحساب التشغيلي' } }],
  }),
  base({
    id: 'd_cn975', approverId: 'p_faisal', agentId: 'a_invoice', actionKey: 'credit', title: { en: 'Post credit note CN-0975 to Najd Packaging', ar: 'ترحيل إشعار دائن CN-0975 لشركة نجد للتغليف' },
    risk: 'low', dueAt: inH(3), receivedAt: today(200), impact: 640, cost: 0.4, status: 'decided', decidedBy: 'p_lama', decidedVia: 'teams', decidedAt: today(20),
    stateText: { en: 'Decided by Lama in Teams', ar: 'بتّت فيه لمى عبر Teams' },
  }),
  base({
    id: 'd_4460', approverId: 'p_faisal', agentId: 'a_invoice', actionKey: 'pay', title: { en: 'Pay invoice INV-4460 to Eastern Fuel', ar: 'سداد الفاتورة INV-4460 لشركة وقود الشرقية' },
    risk: 'medium', dueAt: inH(8), receivedAt: yesterday(16), impact: 17300, cost: 1.1, status: 'withdrawn',
    stateText: { en: 'Withdrawn: run cancelled by Sara', ar: 'سُحب: ألغت سارة التشغيل' },
  }),
  base({
    id: 'd_4421', approverId: 'p_faisal', agentId: 'a_invoice', actionKey: 'pay', title: { en: 'Pay invoice INV-4421 to Al Bayan Office Supply', ar: 'سداد الفاتورة INV-4421 لمؤسسة البيان للأدوات المكتبية' },
    risk: 'low', dueAt: daysAgo(2, 18), receivedAt: daysAgo(3, 10), impact: 2140, cost: 0.5, status: 'expired',
    stateText: { en: 'Expired at 18:00 Riyadh under the Payments rule', ar: 'انتهت صلاحيته الساعة 18:00 بتوقيت الرياض وفق قاعدة المدفوعات' },
  }),
  base({
    id: 'd_zatca', approverId: 'p_faisal', agentId: 'a_ext_tax', actionKey: 'resubmit', title: { en: 'Resubmit e-invoice INV-4390 to ZATCA', ar: 'إعادة إرسال الفاتورة الإلكترونية INV-4390 إلى هيئة الزكاة' },
    risk: 'low', dueAt: inH(40), receivedAt: daysAgo(2, 11), cost: 0.3, status: 'held', model: MODEL_EXT,
    stateText: { en: 'Held: agent stopped by an admin', ar: 'معلّق: أوقف المسؤول الوكيل' },
    changes: [{ en: 'Sends the corrected e-invoice XML to ZATCA.', ar: 'يرسل ملف الفاتورة الإلكترونية المصحح إلى هيئة الزكاة.' }],
  }),
  base({
    id: 'd_4433', approverId: 'p_faisal', agentId: 'a_invoice', actionKey: 'pay', title: { en: 'Pay invoice INV-4433 to Tihama Logistics', ar: 'سداد الفاتورة INV-4433 لشركة تهامة للخدمات اللوجستية' },
    risk: 'medium', dueAt: ago(3), receivedAt: daysAgo(2, 9), impact: 31800, cost: 1.9, status: 'escalated', otherApproverId: 'p_sara',
    stateText: { en: 'Escalated to Sara at 14:00', ar: 'صُعّد إلى سارة الساعة 14:00' },
    changes: [{ en: 'Sends SAR 31,800.00 to Tihama Logistics.', ar: 'يحوّل 31,800.00 ر.س إلى شركة تهامة للخدمات اللوجستية.' }],
  }),
  base({
    id: 'd_pb112', approverId: 'p_faisal', agentId: 'a_p2p', actionKey: 'batch', title: { en: 'Payment batch PB-112 partly done', ar: 'دفعة السداد PB-112 نُفذت جزئيًا' },
    risk: 'medium', dueAt: daysAgo(1, 12), receivedAt: daysAgo(3, 14), impact: 46200, cost: 3.2, status: 'failed', decidedBy: 'p_faisal', decidedAt: daysAgo(3, 15),
    stateText: { en: 'Approved by you. 18 of 20 paid; 2 failed and were not retried.', ar: 'اعتمدتها. سُدّدت 18 من 20، وفشلت دفعتان ولم تُعد محاولتهما.' },
    changes: [{ en: 'Sent 20 payments worth SAR 46,200.00.', ar: 'أرسل 20 دفعة بقيمة 46,200.00 ر.س.' }],
    evidence: [{ id: 'e1', source: { en: 'SNB bank API, batch PB-112 result', ar: 'واجهة البنك الأهلي، نتيجة الدفعة PB-112' }, passage: { en: '18 accepted, 1 rejected (IBAN closed), 1 timed out.', ar: 'قُبلت 18، ورُفضت واحدة (آيبان مغلق)، وانتهت مهلة واحدة.' }, syncedAt: daysAgo(3, 16) }],
    outcome: {
      done: [{ en: '18 payments sent, SAR 41,350.00', ar: 'أُرسلت 18 دفعة بقيمة 41,350.00 ر.س' }],
      undone: [{ en: 'SAP ledger update for the 2 failed payments reversed', ar: 'عُكس تحديث دفتر SAP للدفعتين الفاشلتين' }],
      notUndone: [{ en: 'Payment to Qassim Dairy rejected by the bank: IBAN closed', ar: 'رفض البنك الدفعة لشركة ألبان القصيم: الآيبان مغلق' }, { en: 'Payment to Jouf Farms timed out at the bank', ar: 'انتهت مهلة الدفعة لمزارع الجوف لدى البنك' }],
    },
  }),
  base({
    id: 'd_4480', approverId: 'p_faisal', agentId: 'a_invoice', actionKey: 'pay', title: { en: 'Pay invoice INV-4480 to Hail Agri', ar: 'سداد الفاتورة INV-4480 لشركة حائل الزراعية' },
    summary: { en: 'Returned by Hind: not my area', ar: 'أعادته هند: ليس من اختصاصي' },
    risk: 'low', dueAt: inH(9), receivedAt: today(15), impact: 3900, cost: 0.6, returnedBy: { personId: 'p_hind', reason: { en: 'Not my area', ar: 'ليس من اختصاصي' } },
    changes: [{ en: 'Sends SAR 3,900.00 to Hail Agri.', ar: 'يحوّل 3,900.00 ر.س إلى شركة حائل الزراعية.' }],
    evidence: [{ id: 'e1', source: { en: 'SAP, invoice INV-4480', ar: 'SAP، الفاتورة INV-4480' }, passage: { en: 'Seed stock, 3 pallets. SAR 3,900.00.', ar: 'بذور، 3 منصات. 3,900.00 ر.س.' }, syncedAt: ago(0.5) }],
  }),

  /* Sara: second approver, own estimate, escalation she received. */
  base({
    id: 'd_pb118', approverId: 'p_sara', requesterId: 'p_faisal', agentId: 'a_p2p', actionKey: 'batch', title: { en: 'Release payment batch PB-118, 20 payments', ar: 'إطلاق دفعة السداد PB-118، تضم 20 دفعة' },
    summary: { en: 'Yousef approved; yours completes it', ar: 'اعتمدها يوسف، واعتمادك يكملها' },
    risk: 'high', dueAt: inH(5), receivedAt: today(140), unread: true, impact: 412800, cost: 6.1,
    changes: [
      { en: 'Sends 20 payments worth SAR 412,800.00 through the SNB bank API at 15:00.', ar: 'يرسل 20 دفعة بقيمة 412,800.00 ر.س عبر واجهة البنك الأهلي الساعة 15:00.' },
      { en: 'Marks 34 invoices as paid in SAP.', ar: 'يُعلِّم 34 فاتورة مسددة في SAP.' },
    ],
    evidence: [
      { id: 'e1', source: { en: 'Payment proposal run 118', ar: 'مقترح السداد رقم 118' }, passage: { en: '20 suppliers, 34 invoices, all matched and due by 15 Dec.', ar: '20 موردًا و34 فاتورة، جميعها مطابقة ومستحقة قبل 15 ديسمبر.' }, syncedAt: ago(1) },
      { id: 'e2', source: { en: 'SNB balance, operating account', ar: 'رصيد البنك الأهلي، الحساب التشغيلي' }, passage: { en: 'Available SAR 1,904,220.00 at 08:00.', ar: 'المتاح 1,904,220.00 ر.س الساعة 08:00.' }, syncedAt: ago(4) },
      { id: 'e3', source: { en: 'Vendor master, bank changes in 30 days', ar: 'بيانات الموردين، تغييرات البنوك خلال 30 يومًا' }, passage: { en: '1 change: Al Faisaliah Supplies, 2 Dec, confirmed by phone.', ar: 'تغيير واحد: مؤسسة الفيصلية للتوريدات، 2 ديسمبر، مؤكد هاتفيًا.' }, syncedAt: ago(1) },
    ],
    uncertainty: [{ en: 'One supplier changed bank details 7 days ago.', ar: 'غيّر أحد الموردين بياناته البنكية قبل 7 أيام.' }],
    confidence: { level: 'high', basis: { en: 'All 34 invoices matched to orders and receipts.', ar: 'جميع الفواتير الـ34 مطابقة للطلبات والاستلامات.' } },
    verifier: { findings: 0, text: { en: 'Checked by the verifier: no findings.', ar: 'راجعه المدقق: لا ملاحظات.' } },
    undo: UNDO_NO, policy: { rule: PAY_RULE, level: TWO, steps: [{ personId: 'p_yousef', state: 'approved' }, { personId: 'p_sara', state: 'you' }] },
    impactLines: [{ kind: 'money', count: 412800, amount: 412800, text: { en: 'leaves the operating account', ar: 'تخرج من الحساب التشغيلي' } }, { kind: 'connections', count: 2, direction: 'affected' }],
    delivery: SENT(['teams', 'email'], 140),
  }),
  base({
    id: 'd_wo77', approverId: 'p_sara', agentId: 'a_close', actionKey: 'writeoff', title: { en: 'Write off receivable from Najd Logistics', ar: 'شطب مستحقات شركة نجد اللوجستية' },
    risk: 'high', dueAt: inH(30), receivedAt: yesterday(13), impact: 128000, cost: 2.7,
    ownEstimate: { en: 'SAR 128,000.00, 100% of the balance', ar: '128,000.00 ر.س، كامل الرصيد' },
    changes: [{ en: 'Writes off the full balance and closes the account in SAP.', ar: 'يشطب كامل الرصيد ويغلق الحساب في SAP.' }],
    evidence: [{ id: 'e1', source: { en: 'Court ruling 4471/2026', ar: 'حكم المحكمة 4471/2026' }, passage: { en: 'Najd Logistics declared insolvent on 28 Nov.', ar: 'أُعلن إعسار شركة نجد اللوجستية في 28 نوفمبر.' }, syncedAt: ago(8) }],
    uncertainty: [{ en: 'A partial recovery from the liquidator is possible in 2027.', ar: 'قد يُسترد جزء من المصفي خلال 2027.' }],
    undo: { available: false, text: { en: "Can't be undone after the period closes.", ar: 'لا يمكن التراجع بعد إقفال الفترة.' } },
    policy: { rule: { en: 'Write-offs rule', ar: 'قاعدة الشطب' }, level: { en: 'Finance director, own estimate first', ar: 'مديرة المالية، بتقدير مستقل أولًا' } },
    impactLines: [{ kind: 'money', count: 128000, amount: 128000, text: { en: 'removed from receivables', ar: 'تُحذف من الذمم المدينة' } }],
  }),
  base({
    id: 'd_4433s', approverId: 'p_sara', agentId: 'a_invoice', actionKey: 'pay', title: { en: 'Pay invoice INV-4433 to Tihama Logistics', ar: 'سداد الفاتورة INV-4433 لشركة تهامة للخدمات اللوجستية' },
    summary: { en: 'Escalated from Faisal, past due', ar: 'مُصعّد من فيصل، تجاوز موعده' },
    risk: 'medium', dueAt: ago(3), receivedAt: today(180), unread: true, impact: 31800, cost: 1.9,
    changes: [{ en: 'Sends SAR 31,800.00 to Tihama Logistics.', ar: 'يحوّل 31,800.00 ر.س إلى شركة تهامة للخدمات اللوجستية.' }],
    evidence: [{ id: 'e1', source: { en: 'SAP, invoice INV-4433', ar: 'SAP، الفاتورة INV-4433' }, passage: { en: 'Freight Jeddah to Riyadh, 12 trips.', ar: 'شحن من جدة إلى الرياض، 12 رحلة.' }, syncedAt: ago(0.5) }],
  }),
  base({
    id: 'd_lv20', approverId: 'p_sara', agentId: 'a_expense', actionKey: 'flag', deputyFor: 'p_hind', title: { en: 'Approve 3 travel claims for the Jeddah audit', ar: 'اعتماد 3 مطالبات سفر لتدقيق جدة' },
    risk: 'low', dueAt: inH(22), receivedAt: yesterday(10), impact: 7420, cost: 0.4,
    changes: [{ en: 'Approves 3 claims worth SAR 7,420.00 for payroll.', ar: 'يعتمد 3 مطالبات بقيمة 7,420.00 ر.س للصرف مع الرواتب.' }],
    evidence: [{ id: 'e1', source: { en: 'Concur, trip JED-1203', ar: 'Concur، الرحلة JED-1203' }, passage: { en: 'All within policy.', ar: 'جميعها ضمن السياسة.' }, syncedAt: ago(5) }],
  }),

  /* Low-risk logged work: digest only (M2.5). */
  ...Array.from({ length: 9 }, (_, i) => base({
    id: `d_dg${i}`, approverId: i < 6 ? 'p_faisal' : 'p_sara', agentId: i % 3 === 0 ? 'a_expense' : 'a_invoice', actionKey: `log${i}`, digest: true,
    title: i % 3 === 0 ? { en: `Checked expense claim EXP-23${10 + i}`, ar: `راجع مطالبة المصروفات EXP-23${10 + i}` } : { en: `Matched invoice INV-45${10 + i} to its order`, ar: `طابق الفاتورة INV-45${10 + i} مع أمر الشراء` },
    risk: 'low', dueAt: inH(48), receivedAt: today(30 + i * 20), cost: 0.1, status: 'decided',
  })),
];

// The demo signs in as admins first (Noura, Omar), so they get their own copy of Faisal's open items.
for (const pid of ['p_noura', 'p_omar']) {
  for (const d of DECISIONS.filter((x) => x.approverId === 'p_faisal' && true)) {
    DECISIONS.push({ ...structuredClone(d), id: `${d.id}${pid === 'p_noura' ? 'a' : 'b'}`, approverId: pid });
  }
}

/* Runs the person started or follows (M6, S9, S14). */
export const RUNS: WorkRun[] = [
  {
    id: 'r_7741', agentId: 'a_invoice', startedBy: 'p_faisal', title: { en: 'Match December invoices for Gulf Steel', ar: 'مطابقة فواتير ديسمبر لشركة الخليج للحديد' },
    state: 'running', startedAt: ago(0.4), cost: 3.4, budget: 10, version: '3.1', trigger: { en: 'Started by you from Ask', ar: 'بدأته من صفحة اطلب' },
    current: { en: 'Matching invoices to purchase orders', ar: 'مطابقة الفواتير مع أوامر الشراء' }, next: { en: 'Prepare exceptions list', ar: 'إعداد قائمة الاستثناءات' }, activity: 'reading',
    progress: { done: 128, total: 400, failed: 3, noun: { en: 'invoices', ar: 'فاتورة' } },
    steps: [
      { id: 's1', name: { en: 'Read December invoices from SAP', ar: 'قراءة فواتير ديسمبر من SAP' }, state: 'done', tool: 'SAP', durationText: { en: '40 s', ar: '40 ث' }, cost: 0.6 },
      { id: 's2', name: { en: 'Read open purchase orders', ar: 'قراءة أوامر الشراء المفتوحة' }, state: 'done', tool: 'SAP', durationText: { en: '22 s', ar: '22 ث' }, cost: 0.4 },
      { id: 's3', name: { en: 'Match invoices to purchase orders', ar: 'مطابقة الفواتير مع أوامر الشراء' }, state: 'current', tool: 'Allam 2', cost: 2.4 },
      { id: 's4', name: { en: 'Prepare exceptions list', ar: 'إعداد قائمة الاستثناءات' }, state: 'next' },
      { id: 's5', name: { en: 'Ask you to approve the matches', ar: 'طلب اعتمادك للمطابقات' }, state: 'next' },
    ],
    sandbox: { caps: { en: 'Isolated sandbox, outbound traffic denied except SAP. Caps: 2 CPU, 4 GB memory, 10 min per step.', ar: 'بيئة معزولة، والاتصال الخارجي ممنوع عدا SAP. الحدود: معالجان، 4 جيجابايت ذاكرة، 10 دقائق لكل خطوة.' } },
    dedupe: { en: 'SAP sent the invoice event for INV-4471 twice; one run started.', ar: 'أرسل SAP حدث الفاتورة INV-4471 مرتين، وبدأ تشغيل واحد.' },
  },
  {
    id: 'r_7702', agentId: 'a_p2p', startedBy: 'p_faisal', title: { en: 'Prepare payment batch PB-121', ar: 'إعداد دفعة السداد PB-121' },
    state: 'waiting-approval', startedAt: ago(2.6), cost: 4.2, budget: 15, version: '1.0', trigger: SCHEDULE,
    current: { en: 'Waiting for approval from Sara Alotaibi', ar: 'بانتظار اعتماد سارة العتيبي' }, next: { en: 'Send payments to SNB', ar: 'إرسال الدفعات إلى البنك الأهلي' },
    waitingOn: { kind: 'approval', text: { en: 'Waiting for approval from Sara Alotaibi', ar: 'بانتظار اعتماد سارة العتيبي' }, since: ago(2) },
    steps: [
      { id: 's1', name: { en: 'Collect due invoices', ar: 'جمع الفواتير المستحقة' }, state: 'done', tool: 'Invoice matcher', cost: 1.8 },
      { id: 's2', name: { en: 'Check vendor bank details', ar: 'التحقق من البيانات البنكية للموردين' }, state: 'done', tool: 'Vendor onboarding', cost: 1.1 },
      { id: 's3', name: { en: 'Approval of the batch', ar: 'اعتماد الدفعة' }, state: 'waiting', statusText: { en: 'Waiting for Sara Alotaibi for 2 h', ar: 'بانتظار سارة العتيبي منذ ساعتين' } },
      { id: 's4', name: { en: 'Send payments to SNB', ar: 'إرسال الدفعات إلى البنك الأهلي' }, state: 'next' },
    ],
    branches: [
      { id: 'b1', name: { en: 'Invoice matcher', ar: 'مطابقة الفواتير' }, status: 'done', step: { en: '34 invoices matched', ar: 'طُوبقت 34 فاتورة' }, startedMinsAgo: 156, endedMinsAgo: 140 },
      { id: 'b2', name: { en: 'Vendor onboarding', ar: 'تسجيل الموردين' }, status: 'done', step: { en: '20 bank accounts checked', ar: 'فُحص 20 حسابًا بنكيًا' }, startedMinsAgo: 140, endedMinsAgo: 128 },
      { id: 'b3', name: { en: 'ZATCA e-invoice check', ar: 'فحص الفوترة الإلكترونية' }, status: 'failed', step: { en: 'Vendor did not answer; skipped by the error path', ar: 'لم يستجب المورد، فتُخطّي عبر مسار الخطأ' }, startedMinsAgo: 128, endedMinsAgo: 120 },
    ],
    decisionId: 'd_pb118',
  },
  {
    id: 'r_7690', agentId: 'a_close', startedBy: 'p_faisal', title: { en: 'Post November accruals', ar: 'ترحيل استحقاقات نوفمبر' },
    state: 'waiting-connector', startedAt: ago(1.3), cost: 1.1, budget: 8, version: '2.0', trigger: { en: 'Started by you', ar: 'بدأته أنت' },
    current: { en: 'Waiting for your SAP sign-in', ar: 'بانتظار تسجيل دخولك إلى SAP' }, next: { en: 'Post 12 journal entries', ar: 'ترحيل 12 قيدًا' }, activity: 'waiting',
    waitingOn: { kind: 'connector', text: { en: 'Waiting for your SAP sign-in since 10:12', ar: 'بانتظار تسجيل دخولك إلى SAP منذ 10:12' }, since: ago(1.1), connector: 'SAP S/4HANA' },
    steps: [
      { id: 's1', name: { en: 'Read trial balance', ar: 'قراءة ميزان المراجعة' }, state: 'done', tool: 'SAP' },
      { id: 's2', name: { en: 'Post 12 journal entries', ar: 'ترحيل 12 قيدًا' }, state: 'waiting', statusText: { en: 'Your SAP session expired. Sign in to continue.', ar: 'انتهت جلستك في SAP. سجّل الدخول للمتابعة.' } },
    ],
  },
  {
    id: 'r_7655', agentId: 'a_invoice', startedBy: 'p_faisal', title: { en: 'Reconcile supplier statements for Q4', ar: 'تسوية كشوف الموردين للربع الرابع' },
    state: 'paused', startedAt: ago(5), cost: 2.2, budget: 10, version: '3.1', trigger: { en: 'Started by you', ar: 'بدأته أنت' },
    current: { en: 'Paused at step 2', ar: 'متوقف مؤقتًا في الخطوة 2' },
    pausedBy: { text: { en: 'Paused: your access to Supplier ledger changed at 09:40.', ar: 'متوقف مؤقتًا: تغيّرت صلاحيتك على دفتر الموردين الساعة 09:40.' }, next: { en: 'Request access', ar: 'طلب الوصول' }, nextKind: 'request-access' },
    steps: [
      { id: 's1', name: { en: 'Read supplier statements', ar: 'قراءة كشوف الموردين' }, state: 'done' },
      { id: 's2', name: { en: 'Compare with Supplier ledger', ar: 'المقارنة مع دفتر الموردين' }, state: 'waiting', statusText: { en: 'No access to Supplier ledger since 09:40', ar: 'لا صلاحية على دفتر الموردين منذ 09:40' } },
      { id: 's3', name: { en: 'Draft differences report', ar: 'صياغة تقرير الفروقات' }, state: 'next' },
    ],
  },
  {
    id: 'r_7610', agentId: 'a_close', startedBy: 'p_faisal', title: { en: 'Post FX revaluation for November', ar: 'ترحيل إعادة تقييم العملات لشهر نوفمبر' },
    state: 'failed', startedAt: ago(26), endedAt: ago(25.8), cost: 1.6, budget: 8, version: '2.0', trigger: SCHEDULE,
    stateText: { en: 'Failed at step 4: SAP rejected the request (401)', ar: 'فشل في الخطوة 4: رفض SAP الطلب (401)' },
    failure: { where: { en: 'Step 4, post journal entries, failed: SAP rejected the request (401).', ar: 'فشلت الخطوة 4، ترحيل القيود: رفض SAP الطلب (401).' }, means: { en: 'Nothing was posted.', ar: 'لم يُرحَّل أي قيد.' }, retryHelps: true },
    partial: { en: 'Revaluation worked out for 6 currencies: USD, EUR, GBP, AED, EGP, JPY. Net gain SAR 12,480.00.', ar: 'حُسبت إعادة التقييم لست عملات: الدولار واليورو والجنيه الإسترليني والدرهم والجنيه المصري والين. صافي الربح 12,480.00 ر.س.' },
    steps: [
      { id: 's1', name: { en: 'Read open foreign currency items', ar: 'قراءة البنود المفتوحة بالعملات' }, state: 'done' },
      { id: 's2', name: { en: 'Fetch SAMA closing rates', ar: 'جلب أسعار الإقفال من البنك المركزي' }, state: 'done' },
      { id: 's3', name: { en: 'Work out revaluation', ar: 'حساب إعادة التقييم' }, state: 'done' },
      { id: 's4', name: { en: 'Post journal entries', ar: 'ترحيل القيود' }, state: 'failed', statusText: { en: 'SAP rejected the request (401). Retry, or ask Hind Alzahrani for help.', ar: 'رفض SAP الطلب (401). أعد المحاولة أو اطلب المساعدة من هند الزهراني.' } },
    ],
  },
  {
    id: 'r_7611', agentId: 'a_close', startedBy: 'p_faisal', title: { en: 'Post FX revaluation for November', ar: 'ترحيل إعادة تقييم العملات لشهر نوفمبر' },
    state: 'completed', startedAt: ago(25), endedAt: ago(24.9), cost: 1.2, budget: 8, version: '2.0', trigger: { en: 'Retry started by you', ar: 'إعادة محاولة بدأتها أنت' }, retryOf: 'r_7610',
    stateText: { en: 'Completed in 6 min, SAR 1.20', ar: 'اكتمل في 6 دقائق، 1.20 ر.س' },
    stamp: { en: 'Prepared by Month-end close, approved by Hind Alzahrani', ar: 'أعدّه وكيل إقفال نهاية الشهر، واعتمدته هند الزهراني' },
    output: { en: '6 journal entries posted, net FX gain SAR 12,480.00 to account 7210.', ar: 'رُحّلت 6 قيود، وصافي ربح العملات 12,480.00 ر.س على الحساب 7210.' },
    steps: [
      { id: 's1', name: { en: 'Read open foreign currency items', ar: 'قراءة البنود المفتوحة بالعملات' }, state: 'done' },
      { id: 's2', name: { en: 'Fetch SAMA closing rates', ar: 'جلب أسعار الإقفال من البنك المركزي' }, state: 'done' },
      { id: 's3', name: { en: 'Work out revaluation', ar: 'حساب إعادة التقييم' }, state: 'done' },
      { id: 's4', name: { en: 'Post journal entries', ar: 'ترحيل القيود' }, state: 'done' },
    ],
  },
  {
    id: 'r_7598', agentId: 'a_invoice', startedBy: 'p_faisal', title: { en: 'Draft supplier reminder letters', ar: 'صياغة خطابات تذكير للموردين' },
    state: 'cancelled', startedAt: ago(28), endedAt: ago(27.5), cost: 0.9, budget: 5, version: '3.1', trigger: { en: 'Started by you', ar: 'بدأته أنت' },
    stateText: { en: 'Stopped by you', ar: 'أوقفته أنت' }, withdrawnDecisions: 1,
    actions: [
      { id: 'x1', text: { en: 'Emailed reminder to Gulf Steel', ar: 'أرسل تذكيرًا بالبريد إلى شركة الخليج للحديد' }, state: 'cannot-undo' },
      { id: 'x2', text: { en: 'Added note to vendor record V-2210 in SAP', ar: 'أضاف ملاحظة إلى سجل المورد V-2210 في SAP' }, state: 'done', undoable: true },
      { id: 'x3', text: { en: 'Created follow-up task in Teams', ar: 'أنشأ مهمة متابعة في Teams' }, state: 'undone' },
    ],
    partial: { en: '3 of 9 letters drafted: Gulf Steel, Al Noor Trading, Riyadh Cables.', ar: 'صِيغت 3 من 9 خطابات: الخليج للحديد، والنور التجارية، وكابلات الرياض.' },
    steps: [
      { id: 's1', name: { en: 'Find overdue statements', ar: 'تحديد الكشوف المتأخرة' }, state: 'done' },
      { id: 's2', name: { en: 'Draft letters', ar: 'صياغة الخطابات' }, state: 'skipped', statusText: { en: 'Stopped at 3 of 9', ar: 'توقف عند 3 من 9' } },
    ],
  },
  {
    id: 'r_7580', agentId: 'a_invoice', startedBy: 'p_faisal', title: { en: 'Extract line items from scanned invoices', ar: 'استخراج بنود الفواتير الممسوحة ضوئيًا' },
    state: 'failed', startedAt: ago(50), endedAt: ago(49.8), cost: 2.8, budget: 10, version: '3.1', trigger: { en: 'Started by you', ar: 'بدأته أنت' },
    stateText: { en: 'Stopped: step passed its 10 min limit', ar: 'توقف: تجاوزت الخطوة حدها البالغ 10 دقائق' },
    failure: { where: { en: 'Step 2, read scanned files, passed its 10 min step limit.', ar: 'تجاوزت الخطوة 2، قراءة الملفات الممسوحة، حدها البالغ 10 دقائق.' }, means: { en: '112 of 180 files were read. Nothing was written.', ar: 'قُرئ 112 ملفًا من 180، ولم يُكتب شيء.' }, label: { en: 'Limit reached: step time', ar: 'بلوغ الحد: مدة الخطوة' }, retryHelps: false },
    partial: { en: 'Line items from 112 invoices, ready as a spreadsheet.', ar: 'بنود 112 فاتورة، جاهزة في جدول.' },
    sandbox: { caps: { en: 'Caps: 2 CPU, 4 GB memory, 10 min per step.', ar: 'الحدود: معالجان، 4 جيجابايت ذاكرة، 10 دقائق لكل خطوة.' }, ended: { en: 'Sandbox and its temporary files destroyed at the end of the run.', ar: 'أُزيلت البيئة المعزولة وملفاتها المؤقتة عند انتهاء التشغيل.' } },
    guardrail: { text: { en: 'Guardrail masked 4 national IDs and 2 IBANs in the output.', ar: 'أخفت الضوابط 4 أرقام هوية وطنية ورقمي آيبان في الناتج.' }, masked: { en: 'Supplier IBAN SA03 •••• •••• 4471, ID 10•••••821', ar: 'آيبان المورد SA03 •••• •••• 4471، الهوية 10•••••821' } },
    steps: [
      { id: 's1', name: { en: 'Check 180 files with guardrails', ar: 'فحص 180 ملفًا بالضوابط' }, state: 'done', statusText: { en: '2 files blocked: could not be checked', ar: 'حُجب ملفان: تعذّر فحصهما' } },
      { id: 's2', name: { en: 'Read scanned files', ar: 'قراءة الملفات الممسوحة' }, state: 'failed', statusText: { en: 'Passed its 10 min limit at file 112', ar: 'تجاوزت حدها البالغ 10 دقائق عند الملف 112' } },
    ],
  },
  {
    id: 'r_7712', agentId: 'a_expense', startedBy: 'p_faisal', title: { en: 'Review November travel claims', ar: 'مراجعة مطالبات سفر نوفمبر' },
    state: 'queued', stateText: { en: 'Queued, 2 runs ahead', ar: 'في الانتظار، أمامه تشغيلان' }, startedAt: ago(0.05), cost: 0, budget: 4, version: '1.4', trigger: { en: 'Started by you', ar: 'بدأته أنت' },
    current: { en: 'Starts when a slot is free', ar: 'يبدأ عند توفر مكان' }, next: { en: 'Read 64 claims', ar: 'قراءة 64 مطالبة' },
    steps: [{ id: 's1', name: { en: 'Read 64 claims', ar: 'قراءة 64 مطالبة' }, state: 'next' }],
  },
  {
    id: 'r_7520', agentId: 'a_vendor', startedBy: 'p_faisal', title: { en: 'Check documents for Al Faisaliah Supplies', ar: 'فحص مستندات مؤسسة الفيصلية للتوريدات' },
    state: 'timed-out', startedAt: ago(70), endedAt: ago(69), cost: 0.7, budget: 3, version: '0.4', trigger: { en: 'Started by you', ar: 'بدأته أنت' },
    stateText: { en: 'Timed out waiting for Wathq', ar: 'انتهت المهلة بانتظار خدمة واثق' },
    failure: { where: { en: 'Step 2, check commercial registration, waited 30 min for Wathq.', ar: 'الخطوة 2، التحقق من السجل التجاري، انتظرت 30 دقيقة خدمة واثق.' }, means: { en: 'Nothing was written to the vendor record.', ar: 'لم يُكتب شيء في سجل المورد.' }, retryHelps: true },
    steps: [
      { id: 's1', name: { en: 'Read uploaded documents', ar: 'قراءة المستندات المرفوعة' }, state: 'done' },
      { id: 's2', name: { en: 'Check commercial registration', ar: 'التحقق من السجل التجاري' }, state: 'failed', statusText: { en: 'Wathq did not answer in 30 min', ar: 'لم تستجب خدمة واثق خلال 30 دقيقة' } },
    ],
  },
];

export const ASK_AGENTS: AskAgent[] = [
  { agentId: 'a_invoice', access: 'shared', placeholder: { en: 'Which invoices should I check, and what should I prepare?', ar: 'ما الفواتير التي أراجعها، وما الذي أُعدّه؟' }, libraries: [
    { id: 'l_contracts', name: { en: 'Vendor contracts', ar: 'عقود الموردين' }, stale: { en: 'Synced 3 days ago', ar: 'آخر مزامنة قبل 3 أيام' } },
    { id: 'l_policy', name: { en: 'Finance policies', ar: 'سياسات المالية' } },
    { id: 'l_ledger', name: { en: 'Supplier ledger', ar: 'دفتر الموردين' } },
    { id: 'l_payroll', name: { en: 'Payroll files', ar: 'ملفات الرواتب' }, noAccess: true },
  ] },
  { agentId: 'a_close', access: 'shared', placeholder: { en: 'What should I prepare for the close?', ar: 'ما الذي أُعدّه للإقفال؟' }, libraries: [{ id: 'l_policy', name: { en: 'Finance policies', ar: 'سياسات المالية' } }] },
  { agentId: 'a_expense', access: 'shared', placeholder: { en: 'Which claims should I review?', ar: 'ما المطالبات التي أراجعها؟' }, libraries: [{ id: 'l_travel', name: { en: 'Travel policy', ar: 'سياسة السفر' } }] },
  { agentId: 'a_p2p', access: 'shared', placeholder: { en: 'Which payments should I prepare?', ar: 'ما الدفعات التي أُعدّها؟' }, libraries: [{ id: 'l_ledger', name: { en: 'Supplier ledger', ar: 'دفتر الموردين' } }] },
  { agentId: 'a_vendor', access: 'paused', placeholder: { en: 'Which supplier should I check?', ar: 'أي مورد أتحقق منه؟' }, libraries: [] },
  { agentId: 'a_payroll', access: 'not-shared', placeholder: { en: '', ar: '' }, libraries: [] },
];

export const BRIEF: Brief = {
  goal: { en: 'Find Gulf Steel invoices from November that do not match their purchase orders.', ar: 'تحديد فواتير شركة الخليج للحديد لشهر نوفمبر التي لا تطابق أوامر الشراء.' },
  output: { en: 'A list of mismatches with the reason, and draft credit notes for late deliveries.', ar: 'قائمة بالفروقات وأسبابها، ومسودات إشعارات دائنة للتسليمات المتأخرة.' },
  sources: { en: 'SAP invoices and orders, Vendor contracts', ar: 'فواتير SAP وأوامر الشراء، وعقود الموردين' },
  limits: { en: 'Read only. Credit notes are drafted, not posted.', ar: 'قراءة فقط. تُصاغ الإشعارات الدائنة ولا تُرحَّل.' },
  budget: { min: 6, max: 9 },
  plan: [
    { id: 'p1', title: { en: 'Read 41 November invoices from SAP', ar: 'قراءة 41 فاتورة لشهر نوفمبر من SAP' } },
    { id: 'p2', title: { en: 'Match each to its order and goods receipt', ar: 'مطابقة كل فاتورة مع أمرها وإيصال استلامها' } },
    { id: 'p3', title: { en: 'Check late deliveries against clause 7.2', ar: 'مقارنة التسليمات المتأخرة بالبند 7.2' } },
    { id: 'p4', title: { en: 'Draft credit notes for your approval', ar: 'صياغة الإشعارات الدائنة لاعتمادك' }, asks: true },
  ],
  estimateMinutes: 6,
  remainingCap: 120,
  similarRunId: 'r_7741',
};

export const NOTICES: Notice[] = [
  { id: 'n1', personId: 'p_faisal', at: today(35), unread: true, kind: 'decision', title: { en: 'Pay invoice INV-4471 to Gulf Steel', ar: 'سداد الفاتورة INV-4471 لشركة الخليج للحديد' }, detail: { en: 'Invoice matcher prepared it. Due in 1 h 30 min.', ar: 'أعدّه وكيل مطابقة الفواتير. يستحق خلال ساعة ونصف.' }, href: '/inbox/d_4471', channels: ['auton', 'email'] },
  { id: 'n2', personId: 'p_faisal', at: today(33), unread: true, kind: 'delivery', title: { en: 'Teams could not deliver 2 notices. Sent by email.', ar: 'تعذّر على Teams توصيل إشعارين، فأُرسلا بالبريد.' }, href: '/notifications?tab=settings', channels: ['auton', 'email'] },
  { id: 'n3', personId: 'p_faisal', at: today(50), unread: true, kind: 'reminder', grouped: 3, title: { en: '3 reminders for Credit notes CN-0981 and CN-0982', ar: '3 تذكيرات بالإشعارين الدائنين CN-0981 وCN-0982' }, href: '/inbox/d_cn981', channels: ['auton', 'teams'] },
  { id: 'n4', personId: 'p_faisal', at: today(60), unread: false, kind: 'run-input', title: { en: 'Post November accruals needs your SAP sign-in', ar: 'ترحيل استحقاقات نوفمبر يحتاج تسجيل دخولك إلى SAP' }, href: '/work/r_7690', channels: ['auton', 'teams'] },
  { id: 'n5', personId: 'p_faisal', at: yesterday(19), unread: false, kind: 'escalated', title: { en: 'INV-4433 escalated to Sara', ar: 'صُعّدت الفاتورة INV-4433 إلى سارة' }, detail: { en: 'Past due at 14:00. You can still read it.', ar: 'تجاوزت موعدها الساعة 14:00، ويمكنك الاطلاع عليها.' }, href: '/inbox/d_4433', channels: ['auton', 'email'] },
  { id: 'n6', personId: 'p_faisal', at: yesterday(17), unread: false, kind: 'run-failed', title: { en: 'Post FX revaluation for November failed', ar: 'فشل ترحيل إعادة تقييم العملات لشهر نوفمبر' }, detail: { en: 'SAP rejected the request. Nothing was posted.', ar: 'رفض SAP الطلب، ولم يُرحَّل شيء.' }, href: '/work/r_7610', channels: ['auton', 'teams'] },
  { id: 'n7', personId: 'p_faisal', at: yesterday(7), unread: false, kind: 'decision', heldQuietHours: true, title: { en: 'Post December utilities accrual', ar: 'ترحيل استحقاق المرافق لشهر ديسمبر' }, detail: { en: 'Held during quiet hours', ar: 'أُجّل خلال ساعات الهدوء' }, href: '/inbox/d_acc12', channels: ['auton'] },
  { id: 'n8', personId: 'p_faisal', at: daysAgo(2, 8), unread: false, kind: 'cover', title: { en: 'You cover for Hind Alzahrani until 12 Dec', ar: 'تنوب عن هند الزهراني حتى 12 ديسمبر' }, href: '/me/deputy', channels: ['auton', 'email'] },
  { id: 'n9', personId: 'p_faisal', at: daysAgo(3, 16), unread: false, kind: 'run-done', title: { en: 'Post FX revaluation for November completed', ar: 'اكتمل ترحيل إعادة تقييم العملات لشهر نوفمبر' }, detail: { en: 'Prepared by Month-end close, approved by Hind Alzahrani', ar: 'أعدّه وكيل إقفال نهاية الشهر، واعتمدته هند الزهراني' }, href: '/work/r_7611', channels: ['auton'] },
  { id: 'n10', personId: 'p_sara', at: today(140), unread: true, kind: 'decision', title: { en: 'Release payment batch PB-118, 20 payments', ar: 'إطلاق دفعة السداد PB-118، تضم 20 دفعة' }, detail: { en: 'Yousef approved. Your approval completes it.', ar: 'اعتمدها يوسف، واعتمادك يكملها.' }, href: '/inbox/d_pb118', channels: ['auton', 'teams', 'email'] },
  { id: 'n11', personId: 'p_sara', at: today(100), unread: true, kind: 'owner', title: { en: 'Name a new reviewer for Invoice matcher', ar: 'عيّني مراجعًا جديدًا لوكيل مطابقة الفواتير' }, detail: { en: 'Mansour Alharthi left the organisation.', ar: 'غادر منصور الحارثي المنظمة.' }, href: '/agents/a_invoice', channels: ['auton', 'email'] },
  { id: 'n12', personId: 'p_sara', at: today(180), unread: false, kind: 'escalated', title: { en: 'INV-4433 escalated to you from Faisal', ar: 'صُعّدت إليك الفاتورة INV-4433 من فيصل' }, href: '/inbox/d_4433s', channels: ['auton', 'teams'] },
  { id: 'n13', personId: 'p_sara', at: yesterday(12), unread: false, kind: 'owner', title: { en: 'SAP connector changed to API version 2', ar: 'تغيّر موصل SAP إلى الإصدار 2 من الواجهة' }, detail: { en: 'Used by Invoice matcher and Procure to pay', ar: 'يستخدمه وكيلا مطابقة الفواتير ومن الشراء إلى السداد' }, href: '/agents/a_invoice', channels: ['auton', 'email'] },
];

export const PREFS: Record<string, Prefs> = {};
export const defaultPrefs = (personId: string): Prefs => ({
  channels: {
    auton: { on: true, available: true },
    email: { on: true, available: true, account: personId === 'p_sara' ? 'sara@riyadhfinance.sa' : 'faisal@riyadhfinance.sa' },
    teams: { on: true, available: true, account: personId === 'p_sara' ? 'Sara Alotaibi' : 'Faisal Alshehri' },
    slack: { on: false, available: false, reason: { en: 'Not connected by your admin', ar: 'لم يربطه المسؤول' } },
  },
  events: { decision: true, reminder: true, escalated: true, runDone: true, runFailed: true, cover: true, ownerAlerts: true },
  reminderLead: '4h', lowRisk: 'digest', repeatWindow: '1h',
  quiet: { on: true, from: '22:00', to: '07:00', days: 'every', zone: 'Asia/Riyadh' },
});

export const COVERS: Cover[] = [
  { id: 'cv1', ownerId: 'p_faisal', deputyId: 'p_lama', from: inH(24 * 5), to: inH(24 * 9), scope: 'all', moveWaiting: false, state: 'scheduled' },
  { id: 'cv2', ownerId: 'p_hind', deputyId: 'p_faisal', from: daysAgo(2, 8), to: inH(24 * 3), scope: 'agents', agentIds: ['a_close', 'a_expense'], moveWaiting: false, state: 'active' },
  { id: 'cv3', ownerId: 'p_sara', deputyId: 'p_yousef', from: inH(24 * 2), to: inH(24 * 6), scope: 'amount', maxAmount: 50000, moveWaiting: false, state: 'scheduled' },
];

export const PASSED: PassedItem[] = [
  { id: 'ps1', decisionId: 'd_4492', title: { en: 'Pay invoice INV-4492 to Red Sea Marine', ar: 'سداد الفاتورة INV-4492 لشركة البحر الأحمر البحرية' }, toId: 'p_yousef', at: today(130), state: 'with', note: { en: 'Treasury knows this supplier', ar: 'الخزينة تعرف هذا المورد' } },
  { id: 'ps2', decisionId: 'd_4480', title: { en: 'Pay invoice INV-4480 to Hail Agri', ar: 'سداد الفاتورة INV-4480 لشركة حائل الزراعية' }, toId: 'p_hind', at: yesterday(10), state: 'returned', note: { en: 'Not my area', ar: 'ليس من اختصاصي' } },
  { id: 'ps3', decisionId: 'd_4410', title: { en: 'Post credit note CN-0960 to Qassim Dairy', ar: 'ترحيل إشعار دائن CN-0960 لشركة ألبان القصيم' }, toId: 'p_lama', at: daysAgo(3, 11), state: 'decided' },
];

export const OWNED: OwnedAgent[] = [
  {
    agentId: 'a_invoice', reviewerId: 'p_mansour', deputyId: 'p_yousef', release: '3.2', status: 'active',
    staffAlert: { role: 'reviewer', personId: 'p_mansour', text: { en: 'Mansour Alharthi left the organisation. Name a new reviewer.', ar: 'غادر منصور الحارثي المنظمة. عيّن مراجعًا جديدًا.' } },
    quality: 94, qualityTrend: [91, 92, 92, 93, 92, 94, 95, 94, 93, 94, 95, 94, 94, 94], corrections: 11, decisions30d: 1240, approvedShare: 0.91,
    spend: 18420, budget: 25000, spendTrend: [520, 610, 580, 640, 700, 690, 610, 590, 650, 720, 680, 640, 610, 630],
    scopes: [{ en: 'SAP invoices, read', ar: 'فواتير SAP، قراءة' }, { en: 'SAP payments, write', ar: 'مدفوعات SAP، كتابة' }, { en: 'SNB bank API, payment instructions', ar: 'واجهة البنك الأهلي، أوامر الدفع' }],
    actions: [
      { id: 'match', label: { en: 'Match invoices', ar: 'مطابقة الفواتير' }, mode: 'log', adminMin: 'log' },
      { id: 'credit', label: { en: 'Post credit notes', ar: 'ترحيل الإشعارات الدائنة' }, mode: 'approve', adminMin: 'notify' },
      { id: 'pay', label: { en: 'Send payments', ar: 'إرسال الدفعات' }, mode: 'approve', adminMin: 'approve' },
      { id: 'email', label: { en: 'Email suppliers', ar: 'مراسلة الموردين' }, mode: 'notify', adminMin: 'log' },
    ],
    changes: [
      { id: 'c1', text: { en: 'SAP connector changed to API version 2', ar: 'تغيّر موصل SAP إلى الإصدار 2 من الواجهة' }, at: yesterday(12), reviewed: false },
      { id: 'c2', text: { en: 'Vendor contracts library added 14 files', ar: 'أُضيف 14 ملفًا إلى مكتبة عقود الموردين' }, at: daysAgo(4, 9), reviewed: true },
    ],
    handover: { toId: 'p_hind', sentAt: daysAgo(2, 10), expiresAt: inH(24 * 5), state: 'pending' },
  },
  {
    agentId: 'a_p2p', reviewerId: 'p_omar', deputyId: 'p_yousef', release: '1.0', status: 'stopped-by-admin',
    stoppedBy: { personId: 'p_noura', at: ago(6), reason: { en: 'Payment release rule is under review after a duplicate bank file.', ar: 'قاعدة إطلاق الدفعات قيد المراجعة بعد ملف بنكي مكرر.' } },
    quality: 88, qualityTrend: [90, 89, 90, 88, 87, 88, 89, 88, 86, 87, 88, 88, 87, 88], corrections: 6, decisions30d: 58, approvedShare: 0.84,
    spend: 7340, budget: 8000, spendTrend: [200, 260, 240, 250, 270, 300, 280, 260, 250, 300, 320, 290, 270, 280],
    scopes: [{ en: 'SAP payments, write', ar: 'مدفوعات SAP، كتابة' }, { en: 'SNB bank API, payment instructions', ar: 'واجهة البنك الأهلي، أوامر الدفع' }],
    actions: [
      { id: 'batch', label: { en: 'Release payment batches', ar: 'إطلاق دفعات السداد' }, mode: 'approve', adminMin: 'approve' },
      { id: 'collect', label: { en: 'Collect due invoices', ar: 'جمع الفواتير المستحقة' }, mode: 'log', adminMin: 'log' },
    ],
    changes: [],
  },
];

export const HISTORY: HistoryRec[] = [
  {
    id: 'h_4402', decisionTitle: { en: 'Pay invoice INV-4402 to Gulf Steel', ar: 'سداد الفاتورة INV-4402 لشركة الخليج للحديد' }, agentId: 'a_invoice', outcome: 'approved', decidedBy: 'p_faisal', via: 'self', at: yesterday(11), amount: 51200, cost: 3.1, model: MODEL, version: '3.1', runAsId: 'p_faisal',
    evidence: [
      { id: 'e1', source: { en: 'SAP, invoice INV-4402', ar: 'SAP، الفاتورة INV-4402' }, ref: { en: 'Lines 1 to 4', ar: 'البنود 1 إلى 4' }, state: 'available' },
      { id: 'e2', source: { en: 'Email from Gulf Steel, 28 Nov', ar: 'بريد من الخليج للحديد، 28 نوفمبر' }, ref: { en: 'Message 3 of thread', ar: 'الرسالة 3 في المحادثة' }, state: 'removed-source', removedAt: daysAgo(1, 9) },
      { id: 'e3', source: { en: 'Contracts library, Gulf Steel 2026', ar: 'مكتبة العقود، الخليج للحديد 2026' }, ref: { en: 'Clause 4.3', ar: 'البند 4.3' }, state: 'no-access' },
    ],
    ledger: [
      { id: 'l1', at: yesterday(9), actor: { id: 'a_invoice', kind: 'agent' }, sentence: { en: 'Invoice matcher prepared Pay invoice INV-4402.', ar: 'أعدّ وكيل مطابقة الفواتير طلب سداد الفاتورة INV-4402.' } },
      { id: 'l2', at: yesterday(10.8), actor: { id: 'p_faisal', kind: 'person' }, sentence: { en: 'Faisal Alshehri opened 2 sources.', ar: 'فتح فيصل الشهري مصدرين.' } },
      { id: 'l3', at: yesterday(11), actor: { id: 'p_faisal', kind: 'person' }, sentence: { en: 'Faisal Alshehri approved Pay invoice INV-4402.', ar: 'اعتمد فيصل الشهري سداد الفاتورة INV-4402.' } },
      { id: 'l4', at: yesterday(11.05), actor: { id: 'a_invoice', kind: 'agent' }, sentence: { en: 'Invoice matcher sent the payment instruction to SNB.', ar: 'أرسل وكيل مطابقة الفواتير أمر الدفع إلى البنك الأهلي.' } },
    ],
  },
  {
    id: 'h_acc11', decisionTitle: { en: 'Post November utilities accrual', ar: 'ترحيل استحقاق المرافق لشهر نوفمبر' }, agentId: 'a_close', outcome: 'edited', decidedBy: 'p_faisal', onBehalfOf: 'p_hind', via: 'deputy', at: daysAgo(2, 15), amount: 84100, cost: 2.0, model: MODEL, version: '2.0', runAsId: 'p_hind',
    reason: { en: 'Used the actual bill received this morning.', ar: 'استخدمت الفاتورة الفعلية التي وصلت صباح اليوم.' },
    evidence: [{ id: 'e1', source: { en: 'Saudi Electricity bill, November', ar: 'فاتورة الكهرباء، نوفمبر' }, ref: { en: 'Page 1', ar: 'الصفحة 1' }, state: 'available' }],
    ledger: [
      { id: 'l1', at: daysAgo(2, 14), actor: { id: 'a_close', kind: 'agent' }, sentence: { en: 'Month-end close prepared the accrual.', ar: 'أعدّ وكيل إقفال نهاية الشهر الاستحقاق.' } },
      { id: 'l2', at: daysAgo(2, 15), actor: { id: 'p_faisal', kind: 'person' }, sentence: { en: 'Faisal Alshehri edited the amount and approved, as deputy for Hind Alzahrani.', ar: 'عدّل فيصل الشهري المبلغ واعتمده نيابةً عن هند الزهراني.' }, reason: { en: 'Used the actual bill received this morning.', ar: 'استخدمت الفاتورة الفعلية التي وصلت صباح اليوم.' } },
    ],
  },
  {
    id: 'h_cn960', decisionTitle: { en: 'Post credit note CN-0960 to Qassim Dairy', ar: 'ترحيل إشعار دائن CN-0960 لشركة ألبان القصيم' }, agentId: 'a_invoice', outcome: 'approved', decidedBy: 'p_lama', onBehalfOf: 'p_faisal', via: 'passed', at: daysAgo(3, 12), amount: 880, cost: 0.5, model: MODEL, version: '3.1', runAsId: 'p_faisal',
    evidence: [{ id: 'e1', source: { en: 'Vendor contract 2024.pdf', ar: 'عقد المورد 2024.pdf' }, ref: { en: 'Clause 7.2', ar: 'البند 7.2' }, state: 'removed-retention', removedAt: daysAgo(1, 2) }],
    ledger: [
      { id: 'l1', at: daysAgo(3, 11), actor: { id: 'p_faisal', kind: 'person' }, sentence: { en: 'Faisal Alshehri passed it to Lama Aldosari.', ar: 'أحال فيصل الشهري الطلب إلى لمى الدوسري.' } },
      { id: 'l2', at: daysAgo(3, 12), actor: { id: 'p_lama', kind: 'person' }, sentence: { en: 'Lama Aldosari approved it.', ar: 'اعتمدته لمى الدوسري.' } },
    ],
  },
  {
    id: 'h_exp2240', decisionTitle: { en: 'Return expense claim EXP-2240 to Maha Alsubaie', ar: 'إعادة مطالبة المصروفات EXP-2240 إلى مها السبيعي' }, agentId: 'a_expense', outcome: 'declined', decidedBy: 'p_faisal', via: 'self', at: daysAgo(4, 10), cost: 0.2, model: MODEL, version: '1.4', runAsId: 'p_faisal',
    reason: { en: 'Receipt matches the policy; the agent misread the date.', ar: 'الإيصال مطابق للسياسة، وأخطأ الوكيل في قراءة التاريخ.' },
    evidence: [{ id: 'e1', source: { en: 'Concur, claim EXP-2240', ar: 'Concur، المطالبة EXP-2240' }, ref: { en: 'Receipt 2', ar: 'الإيصال 2' }, state: 'available' }],
    ledger: [{ id: 'l1', at: daysAgo(4, 10), actor: { id: 'p_faisal', kind: 'person' }, sentence: { en: 'Faisal Alshehri declined it.', ar: 'رفضه فيصل الشهري.' }, reason: { en: 'Receipt matches the policy; the agent misread the date.', ar: 'الإيصال مطابق للسياسة، وأخطأ الوكيل في قراءة التاريخ.' } }],
  },
  {
    id: 'h_pb110', decisionTitle: { en: 'Release payment batch PB-110, 46 payments', ar: 'إطلاق دفعة السداد PB-110، تضم 46 دفعة' }, agentId: 'a_p2p', outcome: 'approved', decidedBy: 'p_sara', via: 'self', at: daysAgo(5, 13), amount: 918400, cost: 9.4, model: MODEL, version: '1.0', runAsId: 'p_sara', large: true,
    evidence: Array.from({ length: 6 }, (_, i) => ({ id: `e${i}`, source: { en: `Payment proposal 110, page ${i + 1}`, ar: `مقترح السداد 110، الصفحة ${i + 1}` }, ref: { en: 'All lines', ar: 'كل البنود' }, state: 'available' as const })),
    ledger: [{ id: 'l1', at: daysAgo(5, 13), actor: { id: 'p_sara', kind: 'person' }, sentence: { en: 'Sara Alotaibi approved, second of two approvers.', ar: 'اعتمدتها سارة العتيبي بصفتها المعتمدة الثانية.' } }],
  },
  {
    id: 'h_4421', decisionTitle: { en: 'Pay invoice INV-4421 to Al Bayan Office Supply', ar: 'سداد الفاتورة INV-4421 لمؤسسة البيان للأدوات المكتبية' }, agentId: 'a_invoice', outcome: 'expired', decidedBy: 'p_faisal', via: 'self', at: daysAgo(2, 18), amount: 2140, cost: 0.5, model: MODEL, version: '3.1', runAsId: 'p_faisal',
    evidence: [], ledger: [{ id: 'l1', at: daysAgo(2, 18), actor: { id: 'a_invoice', kind: 'agent' }, sentence: { en: 'The item expired under the Payments rule. Nothing was paid.', ar: 'انتهت صلاحية الطلب وفق قاعدة المدفوعات، ولم يُدفع شيء.' } }],
  },
];
