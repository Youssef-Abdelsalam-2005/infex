import type { Session } from './auth';

export type AppVariables = {
  user: Session['user'] | null;
  session: Session['session'] | null;
};

export type AppEnv = {
  Variables: AppVariables;
};
