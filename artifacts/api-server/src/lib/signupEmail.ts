// Who may open an account. On 2026-12-27 somebody probing the API signed up
// with p…@example.com (nobody can read that mailbox: the welcome email only
// bounces) and then with a guerrillamailblock.com address, confirmed it and got in.
// An address on a throwaway mailbox service, or on a domain where no mailbox
// can exist, is refused at sign-up.

import { DISPOSABLE_EMAIL_DOMAINS } from "./disposableEmailDomains";

/** The documentation domains of RFC 2606. (`.invalid` and `.test` stay: the e2e suite signs up with them.) */
const NO_MAILBOX_DOMAINS = new Set(["example.com", "example.net", "example.org"]);

export function acceptableSignupEmail(email: unknown): boolean {
  // The shape of the address is better-auth's to judge.
  if (typeof email !== "string") return true;
  const labels = email.trim().toLowerCase().split("@").pop()!.split(".");
  // inbox.mailinator.com is mailinator.com: try every parent domain, down to name.tld.
  for (let i = 0; i < labels.length - 1; i++) {
    const domain = labels.slice(i).join(".");
    if (NO_MAILBOX_DOMAINS.has(domain) || DISPOSABLE_EMAIL_DOMAINS.has(domain)) return false;
  }
  return true;
}
