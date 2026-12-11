export type ProfileDraft = {
  name: string;
  displayName: string;
  phone: string;
  birthMonth: string;
  birthDay: string;
  keepPrivate: boolean;
  notifyBirthday: boolean;
  minor: boolean;
};

export function profileFieldsDirty(current: ProfileDraft, saved: ProfileDraft) {
  return (Object.keys(saved) as (keyof ProfileDraft)[]).some((key) => current[key] !== saved[key]);
}

export function profileSaveState(input: { dirty: boolean; saving: boolean; confirmed: boolean }) {
  return {
    disabled: input.saving || !input.dirty,
    label: input.saving ? "Saving…" : "Save profile",
    confirmation: input.confirmed && !input.dirty && !input.saving ? "Profile saved." : "",
  };
}
