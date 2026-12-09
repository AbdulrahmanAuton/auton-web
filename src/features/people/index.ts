import { createElement as h } from 'react';
import { Hammer, KeyRound, Network, Users } from 'lucide-react';
import type { Feature } from '../../app/feature';
import { Assign } from './Assign';
import { BuildingRights } from './BuildingRights';
import { CheckAccess } from './CheckAccess';
import { Deactivate } from './Deactivate';
import { Groups } from './Groups';
import { History } from './History';
import { Orphaned } from './Orphaned';
import { PeopleList } from './PeopleList';
import { PersonDetail } from './PersonDetail';
import { Roles } from './Roles';

const viewers = ['admin', 'team_admin', 'auditor'] as const;
const managers = ['admin', 'team_admin'] as const;
const sara = 'p_sara';

export const feature: Feature = {
  id: 'people',
  segment: 'admin',
  nav: [
    { id: 'people', section: 'access', label: { en: 'People', ar: 'الأشخاص' }, icon: Users, path: '/admin/people', order: 300, roles: [...viewers] },
    { id: 'groups', section: 'access', label: { en: 'Groups', ar: 'المجموعات' }, icon: Network, path: '/admin/groups', order: 310, roles: [...viewers] },
    { id: 'roles', section: 'access', label: { en: 'Roles', ar: 'الأدوار' }, icon: KeyRound, path: '/admin/roles', order: 320, roles: [...viewers] },
    { id: 'building', section: 'access', label: { en: 'Building rights', ar: 'صلاحيات البناء' }, icon: Hammer, path: '/admin/building-rights', order: 330, roles: ['admin'] },
  ],
  routes: [
    { path: '/admin/people', element: h(PeopleList), roles: [...viewers] },
    { path: '/admin/people/assign', element: h(Assign), roles: [...managers] },
    { path: '/admin/people/orphaned', element: h(Orphaned), roles: [...viewers] },
    { path: '/admin/people/history', element: h(History), roles: [...viewers] },
    { path: '/admin/people/check', element: h(CheckAccess), roles: [...viewers] },
    { path: '/admin/people/:id', element: h(PersonDetail), roles: [...viewers] },
    { path: '/admin/people/:id/deactivate', element: h(Deactivate), roles: ['admin'] },
    { path: '/admin/groups', element: h(Groups), roles: [...viewers] },
    { path: '/admin/groups/:id', element: h(Groups), roles: [...viewers] },
    { path: '/admin/roles', element: h(Roles), roles: [...viewers] },
    { path: '/admin/building-rights', element: h(BuildingRights), roles: ['admin'] },
  ],
  screens: [
    // A2 users and roles
    { flow: 'A2', order: 0, title: { en: 'People', ar: 'الأشخاص' }, path: '/admin/people', states: ['loading', 'empty', 'error', 'stale', 'partial'] },
    { flow: 'A2', order: 1, title: { en: 'Invite people', ar: 'دعوة أشخاص' }, path: '/admin/people?invite=1' },
    { flow: 'A2', order: 2, title: { en: 'Person detail', ar: 'تفاصيل الشخص' }, path: '/admin/people/p_lama', states: ['loading', 'error', 'denied'] },
    { flow: 'A2', order: 3, title: { en: 'Change roles', ar: 'تغيير الأدوار' }, path: '/admin/people/p_omar?roles=1' },
    { flow: 'A2', order: 4, title: { en: 'Removed in Entra ID', ar: 'أُزيل من Entra ID' }, path: '/admin/people/p_mansour' },
    { flow: 'A2', order: 5, title: { en: 'Reactivate', ar: 'إعادة التفعيل' }, path: '/admin/people/p_dana?reactivate=1' },
    { flow: 'A2', order: 6, title: { en: 'Deactivate with reassignment', ar: 'إيقاف مع إعادة الإسناد' }, path: '/admin/people/p_khalid/deactivate' },
    { flow: 'A2', order: 7, title: { en: 'Last admin guard', ar: 'حماية آخر مسؤول' }, path: '/admin/people/p_noura/deactivate' },
    { flow: 'A2', order: 8, title: { en: 'Owner needed', ar: 'بحاجة إلى مالك' }, path: '/admin/people/orphaned', states: ['empty'] },
    { flow: 'A2', order: 9, title: { en: 'Changes', ar: 'التغييرات' }, path: '/admin/people/history' },
    { flow: 'A2', order: 10, title: { en: 'People, team admin view', ar: 'الأشخاص، عرض مسؤول الفريق' }, path: '/admin/people', as: sara },
    // P1 roles and delegated admins
    { flow: 'P1', order: 0, segment: 'access', title: { en: 'What each role can do', ar: 'ما يتيحه كل دور' }, path: '/admin/roles', states: ['error'] },
    { flow: 'P1', order: 1, segment: 'access', title: { en: 'Who holds roles', ar: 'من يحمل الأدوار' }, path: '/admin/roles?view=holders', states: ['loading'] },
    { flow: 'P1', order: 2, segment: 'access', title: { en: 'Builder role, team admin', ar: 'دور منشئ الوكلاء، مسؤول الفريق' }, path: '/admin/roles?view=holders', as: sara },
    { flow: 'P1', order: 3, segment: 'access', title: { en: 'Team admins', ar: 'مسؤولو الفرق' }, path: '/admin/roles?view=teams' },
    // P2 groups and people
    { flow: 'P2', order: 0, segment: 'access', title: { en: 'Groups', ar: 'المجموعات' }, path: '/admin/groups', states: ['loading', 'empty', 'error', 'stale'] },
    { flow: 'P2', order: 1, segment: 'access', title: { en: 'Auton group', ar: 'مجموعة أوتون' }, path: '/admin/groups/g_close' },
    { flow: 'P2', order: 2, segment: 'access', title: { en: 'Synced group, read only', ar: 'مجموعة متزامنة للقراءة فقط' }, path: '/admin/groups/g_fin_all' },
    { flow: 'P2', order: 3, segment: 'access', title: { en: 'Removed in Entra ID', ar: 'حُذفت في Entra ID' }, path: '/admin/groups/g_treasury?tab=assigned' },
    { flow: 'P2', order: 4, segment: 'access', title: { en: 'New group', ar: 'مجموعة جديدة' }, path: '/admin/groups?new=1' },
    { flow: 'P2', order: 5, segment: 'access', title: { en: 'Add from a file', ar: 'إضافة من ملف' }, path: '/admin/groups/g_close?dialog=file' },
    { flow: 'P2', order: 6, segment: 'access', title: { en: 'Nesting refused', ar: 'رفض التداخل' }, path: '/admin/groups/g_fin_vendor?dialog=move' },
    { flow: 'P2', order: 7, segment: 'access', title: { en: 'Delete with references', ar: 'حذف مع مراجع' }, path: '/admin/groups/g_builders?dialog=delete' },
    { flow: 'P2', order: 8, segment: 'access', title: { en: 'Groups, team admin view', ar: 'المجموعات، عرض مسؤول الفريق' }, path: '/admin/groups/g_close', as: sara },
    // P3 assign
    { flow: 'P3', order: 0, segment: 'access', title: { en: 'Assign access', ar: 'تعيين صلاحية' }, path: '/admin/people/assign?groups=g_fin_ap&item=c_bank' },
    { flow: 'P3', order: 1, segment: 'access', title: { en: 'Impact preview', ar: 'معاينة الأثر' }, path: '/admin/people/assign?groups=g_fin_ap&item=c_bank&level=1&preview=1' },
    { flow: 'P3', order: 2, segment: 'access', title: { en: 'Blocked bulk assignment', ar: 'تعيين جماعي مرفوض' }, path: '/admin/people/assign?groups=g_treasury,g_fin_ap&item=c_bank&level=1&preview=1' },
    { flow: 'P3', order: 3, segment: 'access', title: { en: 'Assign, team admin', ar: 'التعيين، مسؤول الفريق' }, path: '/admin/people/assign?groups=g_close', as: sara },
    // A12 building rights
    { flow: 'A12', order: 0, title: { en: 'Building rights', ar: 'صلاحيات البناء' }, path: '/admin/building-rights', states: ['loading', 'error'] },
    { flow: 'A12', order: 1, title: { en: 'Building rights, team admin', ar: 'صلاحيات البناء، مسؤول الفريق' }, path: '/admin/building-rights', as: sara },
    // S21 effective permission
    { flow: 'S21', order: 0, segment: 'system', title: { en: 'Check access, blocked', ar: 'التحقق من الصلاحية، محظور' }, path: '/admin/people/check?person=p_lama&agent=a_invoice&action=x_release', states: ['loading', 'error'] },
    { flow: 'S21', order: 1, segment: 'system', title: { en: 'Check access, needs approval', ar: 'التحقق من الصلاحية، يحتاج موافقة' }, path: '/admin/people/check?person=p_sara&agent=a_invoice&action=x_prepare' },
  ],
};
