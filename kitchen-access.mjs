import {accountAddress, accountLabel, usernamePattern} from './kitchen-account.mjs';

const invitePattern = /^[a-f0-9]{64}$/;
const inviteStorageKey = 'kitchen-join-link';

function invitationFromLocation() {
  const fragment = new URLSearchParams(location.hash.slice(1));
  const token = fragment.get('join');
  if (token === null) return null;
  history.replaceState(history.state, '', location.pathname + location.search);
  return invitePattern.test(token) ? token : null;
}

function storedInvitation() {
  try {
    const stored = JSON.parse(localStorage.getItem(inviteStorageKey) || 'null');
    if (invitePattern.test(stored?.token || '') && stored.until > Date.now()) return stored.token;
    localStorage.removeItem(inviteStorageKey);
  } catch {}
  return null;
}

export function kitchenAccess({anchor, getClient, householdChanged}) {
  const startLink = new URL(location.pathname, location.origin);
  startLink.searchParams.set('start', '1');
  const requestedStart = new URLSearchParams(location.search).get('start') === '1';
  const arrivingInvite = invitationFromLocation();
  let invite = arrivingInvite || storedInvitation();
  if (arrivingInvite) {
    try {
      localStorage.setItem(inviteStorageKey, JSON.stringify({
        token: arrivingInvite, until: Date.now() + 7 * 86400000,
      }));
    } catch {}
  }

  const section = document.createElement('section');
  section.id = 'kitchen-setup';
  section.hidden = true;
  section.innerHTML = `
    <h2 id="kitchen-setup-title">Start a kitchen</h2>
    <p id="kitchen-setup-status" role="status"></p>
    <form id="kitchen-signup" hidden>
      <label>Username <input name="username" autocomplete="username" autocapitalize="none" spellcheck="false" minlength="3" maxlength="24" required></label>
      <label>Password <input name="password" type="password" autocomplete="new-password" minlength="8" required></label>
      <div class="row"><button class="primary">Create account</button><button data-access-action="signin" type="button">I already have an account</button></div>
    </form>
    <form id="kitchen-create" hidden>
      <label>Kitchen name <input name="name" maxlength="60" required placeholder="e.g. The Smiths"></label>
      <button class="primary">Create kitchen</button>
    </form>
    <div class="row" id="kitchen-join" hidden>
      <button class="primary" data-access-action="join">Join kitchen</button>
      <button data-access-action="dismiss-invite">Dismiss invite</button>
    </div>`;
  anchor.after(section);

  const dialog = document.createElement('dialog');
  dialog.className = 'bottom-sheet';
  dialog.setAttribute('aria-labelledby', 'kitchen-access-title');
  dialog.innerHTML = `
    <div class="sheet-head"><h2 id="kitchen-access-title">People with access</h2><button aria-label="Close" data-access-action="close">×</button></div>
    <p class="muted">Only people with access can see this kitchen. Meal attendance is managed separately.</p>
    <p role="status" id="kitchen-access-status"></p>
    <div id="kitchen-access-list"></div>
    <form id="kitchen-invite" hidden>
      <button class="primary">Create invite link</button>
    </form>
    <div id="kitchen-invite-link" hidden>
      <label>Share this one-time link with the person you want to invite <input readonly aria-label="Invite link"></label>
      <button data-access-action="copy-invite">Copy link</button>
    </div>
    <div id="kitchen-beta-controls" hidden>
      <h3>Public signup</h3>
      <label>Start a kitchen link <input readonly aria-label="Start a kitchen link"></label>
      <div class="row"><button data-access-action="copy-start">Copy signup link</button>
      <button data-access-action="toggle-beta"></button></div>
    </div>`;
  document.body.append(dialog);

  let user = null, membership = null, membershipKnown = false, beta = null;
  const $setup = selector => section.querySelector(selector);
  const $dialog = selector => dialog.querySelector(selector);
  const setupStatus = text => { $setup('#kitchen-setup-status').textContent = text; };
  const dialogStatus = text => { $dialog('#kitchen-access-status').textContent = text; };
  const rpc = async (name, args) => {
    const client = await getClient();
    const {data, error} = await client.rpc(name, args);
    if (error) throw error;
    return data;
  };

  function showSetup() {
    const needsKitchen = !!user && membershipKnown && !membership;
    const showSignup = !user && (invite || (requestedStart && beta?.signup_open === true));
    section.hidden = !(showSignup || invite || requestedStart && !user || needsKitchen);
    $setup('#kitchen-setup-title').textContent = invite ? 'Join a kitchen' : 'Start a kitchen';
    $setup('#kitchen-signup').hidden = !showSignup;
    $setup('#kitchen-create').hidden = !(needsKitchen && !invite && beta?.signup_open);
    $setup('#kitchen-join').hidden = !(user && membershipKnown && invite);
    if (invite && !user) setupStatus('Create a login to accept this one-time invite.');
    else if (invite && user && membershipKnown) setupStatus('Signed in as ' + (accountLabel(user.email) || 'your account') + '.');
    else if (!invite && beta?.signup_open === false && (requestedStart || needsKitchen)) {
      setupStatus('New kitchens are paused. You can still use an invite to join a kitchen.');
    } else if (!invite && requestedStart && !beta) {
      setupStatus('Checking whether new kitchens are open…');
    } else if (needsKitchen && !invite) {
      setupStatus(beta ? 'Choose a name for your new kitchen.' : 'Checking whether new kitchens are open…');
    } else if (showSignup) setupStatus('Keep your password safe. Email recovery is unavailable for usernames.');
    else setupStatus('');
  }

  function clearInvite() {
    invite = null;
    try { localStorage.removeItem(inviteStorageKey); } catch {}
    showSetup();
  }

  async function refreshBeta() {
    const current = user?.id;
    let result;
    try { result = await rpc('kitchen_beta_status'); }
    catch (error) {
      if (current === user?.id && requestedStart && !invite) setupStatus('Could not check signup availability. Check your connection and reopen the app.');
      throw error;
    }
    if (current === user?.id) {
      beta = result;
      showSetup();
      const controls = $dialog('#kitchen-beta-controls');
      controls.hidden = !beta?.can_manage;
      controls.querySelector('input').value = startLink.href;
      controls.querySelector('[data-access-action="toggle-beta"]').textContent =
        beta?.signup_open ? 'Pause new kitchens' : 'Allow new kitchens';
    }
  }

  async function refreshAccess() {
    const current = user?.id;
    const household = membership?.household_id;
    if (membership?.role !== 'owner') return;
    const list = await rpc('kitchen_access_list');
    if (current !== user?.id || household !== membership?.household_id || !dialog.open) return;
    const target = $dialog('#kitchen-access-list');
    target.replaceChildren();
    for (const member of list.members) {
      const row = document.createElement('p');
      row.textContent = (accountLabel(member.email) || 'Household account') + ' · ' + member.role;
      target.append(row);
    }
    for (const pending of list.invites) {
      const row = document.createElement('p');
      row.className = 'row';
      const text = document.createElement('span');
      text.textContent = 'Unused invite · expires ' +
        new Date(pending.expires_at).toLocaleDateString('en-GB');
      const revoke = document.createElement('button');
      revoke.type = 'button';
      revoke.dataset.accessAction = 'revoke';
      revoke.dataset.invitationId = pending.id;
      revoke.textContent = 'Revoke invite';
      row.append(text, revoke);
      target.append(row);
    }
  }

  async function open() {
    dialogStatus('');
    $dialog('#kitchen-access-list').replaceChildren();
    $dialog('#kitchen-invite').hidden = membership?.role !== 'owner';
    $dialog('#kitchen-beta-controls').hidden = true;
    $dialog('#kitchen-invite-link').hidden = true;
    $dialog('#kitchen-invite-link input').value = '';
    dialog.showModal();
    try { await Promise.all([refreshAccess(), refreshBeta()]); }
    catch { if (dialog.open) dialogStatus('Could not load access details. Check your connection and try again.'); }
  }

  async function copy(input) {
    try { await navigator.clipboard.writeText(input.value); dialogStatus('Link copied.'); }
    catch { input.focus(); input.select(); dialogStatus('Copy the selected link.'); }
  }

  async function join() {
    const current = user?.id, token = invite;
    if (!current || !token) return;
    await rpc('accept_kitchen_invite', {invite_token: token});
    if (current !== user?.id || token !== invite) return;
    clearInvite();
    await householdChanged();
  }

  section.addEventListener('submit', async event => {
    event.preventDefault();
    event.stopPropagation();
    const form = event.target, submit = event.submitter || form.querySelector('button');
    if (submit.disabled) return;
    const fields = new FormData(form);
    const current = user?.id;
    submit.disabled = true;
    try {
      if (form.id === 'kitchen-signup') {
        const client = await getClient();
        const username = fields.get('username').trim().toLowerCase();
        const password = fields.get('password');
        if (!usernamePattern.test(username)) throw new Error('Use 3 to 24 letters, numbers or underscores, starting with a letter.');
        if (new TextEncoder().encode(password).length > 72) throw new Error('Use a password of at most 72 bytes.');
        const {error: registrationError} = await client.functions.invoke('kitchen-register', {
          body: {username, password, invite_token: invite},
        });
        if (registrationError) {
          const detail = await registrationError.context?.json?.().catch(() => null);
          throw new Error(detail?.message || 'Could not create an account. Try again.');
        }
        const {error: signInError} = await client.auth.signInWithPassword({email: accountAddress(username), password});
        form.reset();
        if (signInError) throw new Error('Your account was created. Sign in with your username and password.');

      } else {
        await rpc('create_kitchen', {kitchen_name: fields.get('name').trim()});
        if (current === user?.id) {
          form.reset();
          await householdChanged();
        }
      }
    } catch (error) {
      if (current === user?.id) setupStatus(error.message || 'Could not continue. Check your connection and try again.');
    } finally { submit.disabled = false; }
  });

  section.addEventListener('click', async event => {
    const button = event.target.closest('[data-access-action]');
    if (!button) return;
    if (button.dataset.accessAction === 'signin') {
      anchor.querySelector('.shared-sign-in').open = true;
      anchor.querySelector('#auth-email').focus();
    } else if (button.dataset.accessAction === 'dismiss-invite') clearInvite();
    else if (button.dataset.accessAction === 'join' && !button.disabled) {
      const current = user?.id;
      button.disabled = true;
      try { await join(); }
      catch (error) {
        if (current === user?.id) setupStatus(error.message || 'Could not join. Try again.');
      } finally { button.disabled = false; }
    }
  });

  dialog.addEventListener('submit', async event => {
    event.preventDefault();
    event.stopPropagation();
    const form = event.target, submit = event.submitter || form.querySelector('button');
    if (submit.disabled) return;
    const current = user?.id;
    submit.disabled = true;
    dialogStatus('');
    $dialog('#kitchen-invite-link').hidden = true;
    try {
      const token = await rpc('create_kitchen_invite');
      if (current !== user?.id || !dialog.open) return;
      const link = new URL(location.pathname, location.origin);
      link.hash = 'join=' + token;
      const wrapper = $dialog('#kitchen-invite-link');
      wrapper.querySelector('input').value = link.href;
      wrapper.hidden = false;
      form.reset();
      dialogStatus('Invite ready. Share it with the person you invited.');
      await refreshAccess();
    } catch (error) {
      if (current === user?.id && dialog.open) dialogStatus(error.message || 'Could not create the invite.');
    } finally { submit.disabled = false; }
  });

  dialog.addEventListener('click', async event => {
    const button = event.target.closest('[data-access-action]');
    if (!button) return;
    const action = button.dataset.accessAction;
    if (action === 'close') { dialog.close(); return; }
    if (action === 'copy-invite') { await copy($dialog('#kitchen-invite-link input')); return; }
    if (action === 'copy-start') { await copy($dialog('#kitchen-beta-controls input')); return; }
    if (button.disabled) return;
    const current = user?.id;
    button.disabled = true;
    try {
      if (action === 'revoke') {
        await rpc('revoke_kitchen_invite', {invitation_id: button.dataset.invitationId});
        if (current !== user?.id || !dialog.open) return;
        $dialog('#kitchen-invite-link').hidden = true;
        $dialog('#kitchen-invite-link input').value = '';
        dialogStatus('Invite revoked.');
        await refreshAccess();
      } else if (action === 'toggle-beta') {
        const open = !beta?.signup_open;
        await rpc('set_kitchen_signup', {open_to_new_kitchens: open});
        if (current !== user?.id || !dialog.open) return;
        await refreshBeta();
        dialogStatus(open ? 'New kitchens are open.' : 'New kitchens are paused.');
      }
    } catch (error) {
      if (current === user?.id && dialog.open) dialogStatus(error.message || 'Could not save the change.');
    } finally { button.disabled = false; }
  });

  showSetup();

  return {
    open,
    refreshBeta,
    setSession(next) {
      user = next;
      membership = null;
      membershipKnown = false;
      beta = null;
      if (dialog.open) dialog.close();
      $dialog('#kitchen-invite-link input').value = '';
      showSetup();
    },
    setMembership(next) {
      membership = next;
      membershipKnown = true;
      showSetup();
      if (!next) void refreshBeta().catch(() => setupStatus('Could not check signup availability. Reopen the app to retry.'));
    },
  };
}
