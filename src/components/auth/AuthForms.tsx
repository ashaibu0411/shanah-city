"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { getSafeNextPath } from "@/components/auth/AuthPageShell";
import { Button, Card } from "@/components/ui";
import {
  clearBiometricLogin,
  enableBiometricLogin,
  getBiometricLoginAvailability,
  hasBiometricLoginSaved,
  isBiometricUserCancel,
  readBiometricLoginCredentials,
  type BiometricLoginAvailability,
} from "@/lib/native-biometric-login";
import { markGivingHistoryRefreshAfterAuth } from "@/lib/giving-history-client";
import type { SignupGroupOption } from "@/lib/group-types";
import { ParticipationTypePicker } from "@/components/profile/ParticipationTypePicker";
import { BIRTHDAY_FAMILY_NOTICE, BIRTHDAY_MONTHS, validBirthday } from "@/lib/birthday-center";
import type { MemberParticipationType } from "@/lib/member-participation";
import { participationTypeLabel } from "@/lib/member-participation";
import { campuses } from "@/lib/site";

function Field({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold text-night-800">
        {label}
      </label>
      <div className="mt-1">{children}</div>
    </div>
  );
}

const inputClassName =
  "w-full rounded-xl border border-night-900/10 bg-sand-50 px-3 py-2.5 text-sm outline-none ring-night-900/5 focus:ring-2";

function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  placeholder,
  minLength,
  required,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  placeholder?: string;
  minLength?: number;
  required?: boolean;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        id={id}
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        minLength={minLength}
        required={required}
        className={`${inputClassName} pr-11`}
      />
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-night-500 hover:bg-night-900/5 hover:text-night-800"
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        aria-controls={id}
      >
        {visible ? (
          <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
            <path
              fill="currentColor"
              d="M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2zm4.31-.78 3.15 3.15.02-.16c0-1.66-1.34-3-3-3l-.17.01z"
            />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
            <path
              fill="currentColor"
              d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z"
            />
          </svg>
        )}
      </button>
    </div>
  );
}

export function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = getSafeNextPath(searchParams.get("next"));
  const resetSuccess = searchParams.get("reset") === "1";
  const { refresh } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [biometric, setBiometric] = useState<BiometricLoginAvailability | null>(null);
  const [biometricSaved, setBiometricSaved] = useState(false);
  const [enableBiometricNextLogin, setEnableBiometricNextLogin] = useState(true);
  const [biometricLoading, setBiometricLoading] = useState(false);
  const autoBiometricAttempted = useRef(false);
  const biometricSignInInFlight = useRef(false);

  const signInWithBiometric = useCallback(
    async (fromUser: boolean) => {
      if (biometricSignInInFlight.current) return;
      biometricSignInInFlight.current = true;

      setBiometricLoading(true);
      if (fromUser) setError(null);

      try {
        const { email: savedEmail, password: savedPassword } = await readBiometricLoginCredentials();
        setEmail(savedEmail);

        const response = await fetch("/api/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: savedEmail, password: savedPassword }),
        });
        const data = (await response.json().catch(() => ({}))) as {
          error?: string;
          givingStripeSyncAfter?: boolean;
        };

        if (!response.ok) {
          await clearBiometricLogin();
          setBiometricSaved(false);
          setError(
            data.error ??
              "Saved sign-in no longer works (for example after a password change). Use your password, then turn biometrics on again.",
          );
          return;
        }

        markGivingHistoryRefreshAfterAuth(data);
        await refresh();
        router.push(nextPath);
        router.refresh();
      } catch (caught) {
        if (isBiometricUserCancel(caught)) return;
        setError("Could not sign in with biometrics. Use your password instead.");
      } finally {
        setBiometricLoading(false);
        biometricSignInInFlight.current = false;
      }
    },
    [nextPath, refresh, router],
  );

  useEffect(() => {
    void (async () => {
      const [availability, saved] = await Promise.all([
        getBiometricLoginAvailability(),
        hasBiometricLoginSaved(),
      ]);
      setBiometric(availability);
      setBiometricSaved(saved);
    })();
  }, []);

  useEffect(() => {
    if (!biometric?.supported || !biometricSaved || autoBiometricAttempted.current) return;
    autoBiometricAttempted.current = true;
    void signInWithBiometric(false);
  }, [biometric?.supported, biometricSaved, signInWithBiometric]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        givingStripeSyncAfter?: boolean;
      };

      if (!response.ok) {
        setError(data.error ?? "Sign in failed.");
        return;
      }

      markGivingHistoryRefreshAfterAuth(data);
      await refresh();

      if (biometric?.supported) {
        if (enableBiometricNextLogin) {
          try {
            await enableBiometricLogin(email, password);
            setBiometricSaved(true);
          } catch {
            // User cancelled saving to the secure enclave.
          }
        } else {
          await clearBiometricLogin();
          setBiometricSaved(false);
        }
      }

      router.push(nextPath);
      router.refresh();
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  const showBiometricButton = Boolean(biometric?.supported && biometricSaved);
  const biometricLabel = biometric?.label ?? "Biometrics";

  return (
    <Card>
      <h2 className="font-display text-2xl font-semibold text-night-900">Sign in</h2>
      <p className="mt-1 text-sm text-night-600">
        Use the email and password from your member account.
      </p>

      {resetSuccess && (
        <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          Password updated. Sign in with your new password.
        </p>
      )}

      {showBiometricButton ? (
        <div className="mt-6 space-y-3">
          <Button
            type="button"
            className={`w-full ${biometricLoading ? "opacity-70" : ""}`}
            onClick={() => void signInWithBiometric(true)}
            disabled={biometricLoading || loading}
          >
            {biometricLoading ? "Confirming…" : `Sign in with ${biometricLabel}`}
          </Button>
          <p className="text-center text-xs text-night-500">or use your password below</p>
        </div>
      ) : null}

      <form onSubmit={submit} className={`space-y-4 ${showBiometricButton ? "mt-4" : "mt-6"}`}>
        <Field id="sign-in-email" label="Email">
          <input
            id="sign-in-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            required
            className={inputClassName}
          />
        </Field>

        <Field id="sign-in-password" label="Password">
          <PasswordInput
            id="sign-in-password"
            autoComplete="current-password"
            value={password}
            onChange={setPassword}
            placeholder="Your password"
            required
          />
        </Field>

        <p className="text-right text-sm">
          <Link href="/forgot-password" className="font-semibold text-night-800 hover:underline">
            Forgot password?
          </Link>
        </p>

        {biometric?.supported && !biometricSaved ? (
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-night-900/10 bg-sand-50/80 px-3 py-3 text-sm text-night-700">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={enableBiometricNextLogin}
              onChange={(event) => setEnableBiometricNextLogin(event.target.checked)}
            />
            <span>
              Use <span className="font-semibold">{biometricLabel}</span> next time on this device
            </span>
          </label>
        ) : null}

        {error && (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
        )}

        <Button
          type="submit"
          variant={showBiometricButton ? "secondary" : undefined}
          className={`w-full ${loading ? "opacity-70" : ""}`}
        >
          {loading ? "Signing in..." : showBiometricButton ? "Sign in with password" : "Sign in"}
        </Button>
      </form>

      <p className="mt-4 text-center text-sm text-night-600">
        Need an account?{" "}
        <Link
          href={`/sign-up?next=${encodeURIComponent(nextPath)}`}
          className="font-semibold text-night-900 hover:underline"
        >
          Create your profile
        </Link>
      </p>
    </Card>
  );
}

export function SignUpForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = getSafeNextPath(searchParams.get("next"));
  const { refresh } = useAuth();
  const [step, setStep] = useState<"account" | "ministries" | "confirm">("account");
  const [name, setName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [campusId, setCampusId] = useState("colorado");
  const [birthMonth, setBirthMonth] = useState("1");
  const [birthDay, setBirthDay] = useState("");
  const [keepPrivate, setKeepPrivate] = useState(false);
  const [privacyTouched, setPrivacyTouched] = useState(false);
  const [notifyBirthday, setNotifyBirthday] = useState(false);
  const [minorBirthday, setMinorBirthday] = useState(false);
  const [ministryOptions, setMinistryOptions] = useState<SignupGroupOption[]>([]);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);
  const [participationType, setParticipationType] = useState<MemberParticipationType>("member");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (privacyTouched) return;
    setKeepPrivate(!(campusId === "colorado" && !minorBirthday));
  }, [campusId, minorBirthday, privacyTouched]);

  useEffect(() => {
    fetch("/api/groups/signup-options")
      .then((response) => response.json())
      .then((data) => setMinistryOptions(data.groups ?? []))
      .catch(() => setMinistryOptions([]));
  }, []);

  function toggleGroup(groupId: string) {
    setSelectedGroupIds((current) =>
      current.includes(groupId)
        ? current.filter((id) => id !== groupId)
        : [...current, groupId],
    );
  }

  function continueToMinistries(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (!validBirthday(Number(birthMonth), Number(birthDay))) {
      setError("Birth month and day are required.");
      return;
    }

    setStep("ministries");
  }

  async function submitSignup() {
    setLoading(true);
    setError(null);

    const response = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "signup",
        name,
        displayName: displayName.trim() || undefined,
        email,
        phone,
        password,
        campusId,
        groupIds: selectedGroupIds,
        participationType,
        birthMonth: Number(birthMonth),
        birthDay: Number(birthDay),
        keepPrivate: minorBirthday ? true : keepPrivate,
        notifyInApp: notifyBirthday,
        isMinor: minorBirthday,
      }),
    });
    const data = await response.json();
    setLoading(false);

    if (!response.ok) {
      setError(data.error ?? "Sign up failed.");
      return;
    }

    markGivingHistoryRefreshAfterAuth(data);
    await refresh();
    router.push(nextPath);
    router.refresh();
  }

  const selectedGroups = ministryOptions.filter((group) =>
    selectedGroupIds.includes(group.id),
  );
  const pendingGroups = selectedGroups.filter((group) => group.requiresApproval);
  const instantGroups = selectedGroups.filter((group) => !group.requiresApproval);

  if (step === "ministries") {
    return (
      <Card>
        <h2 className="font-display text-2xl font-semibold text-night-900">
          Your ministries
        </h2>
        <p className="mt-1 text-sm text-night-600">
          Select the groups you belong to, or skip groups and connect as a church member, visitor,
          or guest below.
        </p>

        <div className="mt-5">
          <ParticipationTypePicker
            value={participationType}
            onChange={setParticipationType}
            emphasizeNoGroups={selectedGroupIds.length === 0}
          />
        </div>

        <div className="mt-6 space-y-3">
          {ministryOptions.map((group) => (
            <label
              key={group.id}
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-night-900/10 bg-sand-50 p-4"
            >
              <input
                type="checkbox"
                checked={selectedGroupIds.includes(group.id)}
                onChange={() => toggleGroup(group.id)}
                className="mt-1"
              />
              <span>
                <span className="font-semibold text-night-900">{group.name}</span>
                {group.requiresApproval && (
                  <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                    Approval required
                  </span>
                )}
                <span className="mt-1 block text-sm text-night-600">{group.description}</span>
              </span>
            </label>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => setStep("account")}>
            Back
          </Button>
          <Button onClick={() => setStep("confirm")}>Review selections</Button>
        </div>
      </Card>
    );
  }

  if (step === "confirm") {
    return (
      <Card>
        <h2 className="font-display text-2xl font-semibold text-night-900">
          Confirm your profile
        </h2>
        <p className="mt-1 text-sm text-night-600">
          Check your details before creating your account.
        </p>

        <div className="mt-6 space-y-4 text-sm text-night-700">
          <p>
            <strong>Full name:</strong> {name}
          </p>
          {displayName.trim() && (
            <p>
              <strong>Display name:</strong> {displayName.trim()}
            </p>
          )}
          <p>
            <strong>Shown in app as:</strong> {displayName.trim() || name}
          </p>
          <p>
            <strong>Email:</strong> {email}
          </p>
          <p>
            <strong>Birthday:</strong> {BIRTHDAY_MONTHS[Number(birthMonth) - 1]} {birthDay}. The year is not stored.
          </p>
          <p>
            <strong>Birthday privacy:</strong> {minorBirthday || keepPrivate || campusId !== "colorado" || participationType !== "member" ? "Kept private" : "Included on the private Community page"}
          </p>
          <p>
            <strong>Campus:</strong>{" "}
            {campuses.find((campus) => campus.id === campusId)?.name ?? campusId}
          </p>
          <p>
            <strong>Connection type:</strong> {participationTypeLabel(participationType)}
          </p>
          {selectedGroups.length === 0 ? (
            <p>
              <strong>Ministries:</strong> None selected — you can join groups later from
              the Groups page.
            </p>
          ) : (
            <>
              {instantGroups.length > 0 && (
                <div>
                  <strong>Joining now:</strong>
                  <ul className="mt-1 list-disc pl-5">
                    {instantGroups.map((group) => (
                      <li key={group.id}>{group.name}</li>
                    ))}
                  </ul>
                </div>
              )}
              {pendingGroups.length > 0 && (
                <div>
                  <strong>Pending approval:</strong>
                  <ul className="mt-1 list-disc pl-5">
                    {pendingGroups.map((group) => (
                      <li key={group.id}>{group.name}</li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>

        {error && (
          <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
        )}

        <div className="mt-6 flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => setStep("ministries")}>
            Back
          </Button>
          <Button onClick={submitSignup} className={loading ? "opacity-70" : ""}>
            {loading ? "Creating account..." : "Create account"}
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card>
      <h2 className="font-display text-2xl font-semibold text-night-900">
        Create your profile
      </h2>
      <p className="mt-1 text-sm text-night-600">
        Step 1 of 3 — account details. Next you&apos;ll choose your ministries.
      </p>

      <form onSubmit={continueToMinistries} className="mt-6 space-y-4">
        <Field id="sign-up-name" label="Full name">
          <input
            id="sign-up-name"
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Your legal name"
            required
            className={inputClassName}
          />
          <p className="mt-1 text-xs text-night-500">
            Used for church records, check-in, and giving. Not shown publicly if you add a
            display name below.
          </p>
        </Field>

        <Field id="sign-up-display-name" label="Display name (optional)">
          <input
            id="sign-up-display-name"
            autoComplete="nickname"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            placeholder="How others see you in chat and community"
            maxLength={50}
            className={inputClassName}
          />
        </Field>

        <Field id="sign-up-email" label="Email">
          <input
            id="sign-up-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            required
            className={inputClassName}
          />
        </Field>

        <Field id="sign-up-phone" label="Phone (optional)">
          <input
            id="sign-up-phone"
            type="tel"
            autoComplete="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="720-555-0100"
            className={inputClassName}
          />
        </Field>

        <Field id="sign-up-birth-month" label="Birth month">
          <select
            id="sign-up-birth-month"
            value={birthMonth}
            onChange={(event) => setBirthMonth(event.target.value)}
            required
            className={inputClassName}
          >
            {BIRTHDAY_MONTHS.map((label, index) => (
              <option key={label} value={index + 1}>{label}</option>
            ))}
          </select>
        </Field>

        <Field id="sign-up-birth-day" label="Birth day">
          <input
            id="sign-up-birth-day"
            inputMode="numeric"
            min={1}
            max={31}
            required
            value={birthDay}
            onChange={(event) => setBirthDay(event.target.value)}
            placeholder="Day of the month"
            className={inputClassName}
          />
          <p className="mt-1 text-xs text-night-500">Required. The year is not collected.</p>
        </Field>

        <p className="text-sm leading-relaxed text-night-700 dark:text-sand-200">{BIRTHDAY_FAMILY_NOTICE}</p>
        <label className="flex min-h-11 items-center gap-2 text-sm text-night-800">
          <input
            type="checkbox"
            checked={minorBirthday || keepPrivate}
            onChange={(event) => {
              if (minorBirthday) return;
              setPrivacyTouched(true);
              setKeepPrivate(event.target.checked);
            }}
          />
          Keep my birthday private.
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm text-night-800">
          <input type="checkbox" checked={notifyBirthday} onChange={(event) => setNotifyBirthday(event.target.checked)} />
          Optional in-app reminder. No text or email.
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm text-night-800">
          <input
            type="checkbox"
            checked={minorBirthday}
            onChange={(event) => {
              setMinorBirthday(event.target.checked);
              if (event.target.checked) {
                setPrivacyTouched(true);
                setKeepPrivate(true);
              }
            }}
          />
          I am under 18. A guardian must approve a celebration.
        </label>

        <Field id="sign-up-campus" label="Your campus">
          <select
            id="sign-up-campus"
            value={campusId}
            onChange={(event) => setCampusId(event.target.value)}
            className={inputClassName}
          >
            {campuses.map((campus) => (
              <option key={campus.id} value={campus.id}>
                {campus.name} · {campus.city}
              </option>
            ))}
          </select>
        </Field>

        <Field id="sign-up-password" label="Password">
          <PasswordInput
            id="sign-up-password"
            autoComplete="new-password"
            value={password}
            onChange={setPassword}
            placeholder="At least 6 characters"
            minLength={6}
            required
          />
        </Field>

        <Field id="sign-up-confirm" label="Confirm password">
          <PasswordInput
            id="sign-up-confirm"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={setConfirmPassword}
            placeholder="Re-enter password"
            minLength={6}
            required
          />
        </Field>

        {error && (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
        )}

        <Button type="submit" className="w-full">
          Continue to ministries
        </Button>
      </form>

      <p className="mt-4 text-center text-sm text-night-600">
        Already registered?{" "}
        <Link
          href={`/sign-in?next=${encodeURIComponent(nextPath)}`}
          className="font-semibold text-night-900 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </Card>
  );
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [devResetUrl, setDevResetUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);
    setDevResetUrl(null);

    const response = await fetch("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const data = await response.json();
    setLoading(false);

    if (!response.ok) {
      setError(data.error ?? "Could not send reset email.");
      return;
    }

    setMessage(data.message ?? "If an account exists for that email, we sent instructions.");
    if (data.devResetUrl) {
      setDevResetUrl(data.devResetUrl);
    }
  }

  return (
    <Card>
      <h2 className="font-display text-2xl font-semibold text-night-900">Forgot password</h2>
      <p className="mt-1 text-sm text-night-600">
        Enter your member email and we&apos;ll send a reset link if an account exists.
      </p>

      <form onSubmit={submit} className="mt-6 space-y-4">
        <Field id="forgot-email" label="Email">
          <input
            id="forgot-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            required
            className={inputClassName}
          />
        </Field>

        {error && (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
        )}
        {message && (
          <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{message}</p>
        )}
        {devResetUrl && (
          <p className="rounded-xl bg-sand-100 px-4 py-3 text-sm text-night-700">
            Dev reset link:{" "}
            <Link href={devResetUrl} className="font-semibold underline">
              Reset password
            </Link>
          </p>
        )}

        <Button type="submit" className={`w-full ${loading ? "opacity-70" : ""}`}>
          {loading ? "Sending..." : "Send reset link"}
        </Button>
      </form>

      <p className="mt-4 text-center text-sm text-night-600">
        <Link href="/sign-in" className="font-semibold text-night-900 hover:underline">
          Back to sign in
        </Link>
      </p>
    </Card>
  );
}

export function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("Use a password with at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    const response = await fetch("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password }),
    });
    const data = await response.json();
    setLoading(false);

    if (!response.ok) {
      setError(data.error ?? "Could not reset password.");
      return;
    }

    router.push("/sign-in?reset=1");
    router.refresh();
  }

  if (!token) {
    return (
      <Card>
        <h2 className="font-display text-2xl font-semibold text-night-900">Invalid link</h2>
        <p className="mt-2 text-sm text-night-600">
          This password reset link is missing or expired. Request a new one.
        </p>
        <Button href="/forgot-password" className="mt-4">
          Request reset link
        </Button>
      </Card>
    );
  }

  return (
    <Card>
      <h2 className="font-display text-2xl font-semibold text-night-900">Choose a new password</h2>
      <p className="mt-1 text-sm text-night-600">Use at least 8 characters.</p>

      <form onSubmit={submit} className="mt-6 space-y-4">
        <Field id="reset-password" label="New password">
          <input
            id="reset-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={8}
            required
            className={inputClassName}
          />
        </Field>

        <Field id="reset-confirm" label="Confirm new password">
          <input
            id="reset-confirm"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            minLength={8}
            required
            className={inputClassName}
          />
        </Field>

        {error && (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
        )}

        <Button type="submit" className={`w-full ${loading ? "opacity-70" : ""}`}>
          {loading ? "Saving..." : "Update password"}
        </Button>
      </form>
    </Card>
  );
}
