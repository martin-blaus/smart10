import { readStored, removeStored, writeStored } from "../storage";

const KEY = "smart10:room";
const INVITE_PARAM = "sala";

// The room this device is in, so a refresh or a closed app can return to it.
export function rememberRoom(code: string): void {
  writeStored(KEY, code);
}

export function rememberedRoom(): string | null {
  const code = readStored(KEY);
  return typeof code === "string" ? code : null;
}

export function forgetRoom(): void {
  removeStored(KEY);
}

// The code in an invitation link (?sala=ABCD), if the app was opened with one.
export function invitedRoom(): string | null {
  const code = new URLSearchParams(window.location.search).get(INVITE_PARAM)?.trim().toUpperCase();
  return code && /^[A-Z0-9]{4}$/.test(code) ? code : null;
}

export function inviteLink(code: string): string {
  return `${window.location.origin}/?${INVITE_PARAM}=${code}`;
}

// Once used, the link must not pull later launches back to the join screen.
export function clearInvite(): void {
  if (invitedRoom()) window.history.replaceState(null, "", window.location.pathname);
}
