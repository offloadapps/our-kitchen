export const usernamePattern = /^[a-z][a-z0-9_]{2,23}$/;
export const accountDomain = 'accounts.offloadapps.github.io';

export function accountAddress(username) {
  return username + '@' + accountDomain;
}

export function signInAddress(identifier) {
  const value = identifier.trim().toLowerCase();
  return value.includes('@') ? value : accountAddress(value);
}

export function accountLabel(address) {
  return address?.endsWith('@' + accountDomain) ? address.split('@')[0] : address;
}
