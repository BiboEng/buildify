import { EmptyView } from './states';

/** Holds a route open until its screen is built. Deleted once every screen exists. */
export function Stub({ name }: { name: string }) {
  return <EmptyView title={name} detail="This screen is not built yet." />;
}
