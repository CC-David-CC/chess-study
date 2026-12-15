import type {Host} from './run.ts';

// The session object distinguishes successive guests who share a workspace name.
export function studyFiles(host: Host) {
  const session = host.session?.();
  const guest = session?.public.kind === 'anonymous';
  const storage = guest ? 'temporary' : 'mirror';
  const subject = () => guest ? host.storage.workspaceOwner?.() : host.storage.signedInSubject();
  const owner = subject();
  const launch = host.w?.launchContext;
  if (!owner || (launch && (launch.owner !== owner || launch.storage !== storage))) {
    throw Error('Reopen Chess Study in the current session.');
  }
  const valid = () => host.session?.() === session && subject() === owner;
  async function context() {
    if (!valid()) throw Error('The session changed. Reopen Chess Study.');
    const files = guest ? await host.storage.workspaceMirrorContext?.() : await host.storage.mirrorFileContext();
    if (!files || !valid() || !files.valid() || files.owner !== owner || (files.storage ?? 'mirror') !== storage) {
      throw Error('Study files are unavailable in this session.');
    }
    return files;
  }
  function bind(path: string) {
    if (!valid() || !host.w) return;
    host.w.launchContext = Object.freeze({version: 1, storage, path, owner: owner!});
    host.w.title = path.split('/').pop() + ' — Chess Study';
    host.desktop?.render();
  }
  function reset() {
    if (!valid() || !host.w) return;
    delete host.w.launchContext;
    host.w.title = 'Chess Study';
    host.desktop?.render();
  }
  return {owner, guest, valid, context, bind, reset};
}
