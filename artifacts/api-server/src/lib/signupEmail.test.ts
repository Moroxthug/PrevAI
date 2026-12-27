import { describe, test, expect } from "vitest";
import { acceptableSignupEmail } from "./signupEmail";
import { DISPOSABLE_EMAIL_DOMAINS } from "./disposableEmailDomains";

describe("acceptableSignupEmail", () => {
  test("the two addresses of the 2026-12-27 probe are refused", () => {
    expect(acceptableSignupEmail("p123@example.com")).toBe(false);
    expect(acceptableSignupEmail("i456@guerrillamailblock.com")).toBe(false);
  });

  test("throwaway mailboxes are refused whatever the case or the subdomain", () => {
    expect(acceptableSignupEmail("Someone@Mailinator.com")).toBe(false);
    expect(acceptableSignupEmail(" a@yopmail.com ")).toBe(false);
    expect(acceptableSignupEmail("a@inbox.mailinator.com")).toBe(false);
  });

  test("the mailboxes customers really use are accepted", () => {
    for (const domain of ["gmail.com", "libero.it", "pec.it", "legalmail.it", "outlook.it", "icloud.com", "proton.me", "tiscali.it", "rossi-edilizia.it"]) {
      expect(acceptableSignupEmail(`mario@${domain}`), domain).toBe(true);
    }
  });

  test("the e2e suite's own addresses still sign up", () => {
    expect(acceptableSignupEmail("e2e-auth@example.invalid")).toBe(true);
  });

  test("what is not an address at all is left to better-auth", () => {
    expect(acceptableSignupEmail(undefined)).toBe(true);
    expect(acceptableSignupEmail("no-at-sign")).toBe(true);
  });

  test("the list is there, and holds bare domains only", () => {
    expect(DISPOSABLE_EMAIL_DOMAINS.size).toBeGreaterThan(10_000);
    for (const domain of DISPOSABLE_EMAIL_DOMAINS) expect(domain).toMatch(/^[a-z0-9][a-z0-9.-]*\.[a-z0-9-]+$/);
  });
});
