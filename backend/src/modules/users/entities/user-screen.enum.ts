/** Telas do painel que podem ser liberadas para um colaborador (staff). */
export enum UserScreen {
  Dashboard = 'dashboard',
  Products = 'products',
  Sales = 'sales',
  Expenses = 'expenses',
  Reports = 'reports',
}

/** Todas as telas: padrão de novos usuários e o que admins sempre acessam. */
export const ALL_SCREENS: UserScreen[] = Object.values(UserScreen);
