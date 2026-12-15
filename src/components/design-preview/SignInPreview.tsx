"use client";

import Link from "next/link";

export function SignInPreview() {
  return (
    <div className="dx27-signin">
      <div className="dx27-signin__photo">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/home/about-hero-gathering.jpg" alt="People worshiping together at a Shanah City gathering" />
      </div>
      <div className="dx27-signin__form">
        <p className="dx27-review" style={{ margin: "0 0 1.5rem" }}>
          <span>Preview only. This form does not sign anyone in.</span>
          <Link href="/design-preview/2027">Back to homepage</Link>
        </p>
        <p className="dx27-kicker" style={{ color: "#10264a" }}>Shanah City</p>
        <h1>Welcome back.</h1>
        <p className="dx27-lead">Use your church account. New members still register on the current sign-up page.</p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
          }}
        >
          <label>
            Email
            <input type="email" name="email" autoComplete="username" placeholder="you@email.com" />
          </label>
          <label>
            Password
            <input type="password" name="password" autoComplete="current-password" />
          </label>
          <div className="dx27-actions">
            <button className="dx27-btn" type="submit">Sign in</button>
            <Link className="dx27-btn dx27-btn--line" href="/sign-in">Current sign-in page</Link>
          </div>
        </form>
        <p><Link href="/sign-up">Create an account</Link> · <Link href="/forgot-password">Forgot password</Link></p>
      </div>
    </div>
  );
}
