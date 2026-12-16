// Who can do what in chats: the same `can()` checks as the dashboard inbox (dashboard/inbox/case.tsx useCasePerms),
// kept here so the phone bundle does not load the dashboard case screen.
import { can } from '../../merchant/perms';
import { testStore } from '../../merchant/stores';

export function useCasePerms() {
  const role = testStore.use().role;
  return {
    reply: can(role, 'customer.message') || can(role, 'order.fulfil'),
    manage: can(role, 'customer.message') || can(role, 'order.fulfil') || can(role, 'order.refund'),
  };
}
