import { describe, it, expect, vi, beforeEach } from "vitest";
import { signUpAction, loginAction } from "../../actions/auth";
import { db } from "../../lib/db";
import { Role } from "@prisma/client";

vi.mock("../../lib/db", () => ({
  db: {
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
  },
}));

const { sendVerificationCode, linkGuestOrders } = vi.hoisted(() => ({
  sendVerificationCode: vi.fn(),
  linkGuestOrders: vi.fn(),
}));
vi.mock("../../lib/email-verification", () => ({ sendVerificationCode }));
vi.mock("../../lib/guest-account", () => ({ linkGuestOrders }));

vi.mock("next-auth", () => ({
  default: vi.fn(() => ({
    handlers: {},
    auth: vi.fn(),
    signIn: vi.fn(),
    signOut: vi.fn(),
  })),
  AuthError: class AuthError extends Error {
    type: string;
    constructor(message: string, type: string) {
      super(message);
      this.type = type;
    }
  },
}));

vi.mock("@auth/prisma-adapter", () => ({
  PrismaAdapter: vi.fn(),
}));

vi.mock("next-auth/providers/credentials", () => ({
  default: vi.fn(),
}));

vi.mock("../../auth", () => ({
  signIn: vi.fn(),
  signOut: vi.fn(),
  handlers: {},
  auth: vi.fn(),
}));

describe("Auth Server Actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("signUpAction", () => {
    it("fails if email or password is invalid", async () => {
      const res = await signUpAction({
        email: "bademail",
        password: "123",
        name: "A",
      });
      expect(res.success).toBe(false);
      expect(res.error).toBeDefined();
    });

    it("fails if user with email already exists", async () => {
      vi.mocked(db.user.findUnique).mockResolvedValueOnce({
        id: "existing-id",
        email: "test@example.com",
        name: "Existing",
        phone: null,
        password: "hashed",
        role: Role.CUSTOMER,
        isActive: true,
        marketingConsent: false,
        marketingConsentAt: null,
        emailVerifiedAt: null,
        branchId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const res = await signUpAction({
        email: "test@example.com",
        password: "password123",
        name: "Test User",
      });

      expect(res.success).toBe(false);
      expect(res.error).toContain("already exists");
    });

    it("hashes password and creates user on valid sign up", async () => {
      vi.mocked(db.user.findUnique).mockResolvedValueOnce(null);
      sendVerificationCode.mockResolvedValueOnce({ sent: true });
      vi.mocked(db.user.create).mockResolvedValueOnce({
        id: "new-user-id",
        email: "new@example.com",
        name: "New User",
        phone: null,
        password: "hashed_password",
        role: Role.CUSTOMER,
        isActive: true,
        marketingConsent: false,
        marketingConsentAt: null,
        emailVerifiedAt: null,
        branchId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const res = await signUpAction({
        email: "New@Example.com",
        password: "securepassw0rd",
        name: "New User",
      });

      expect(res.success).toBe(true);
      expect(res.needsVerification).toBe(true);
      expect(res.user?.id).toBe("new-user-id");
      expect(db.user.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          email: "new@example.com",
          name: "New User",
          role: Role.CUSTOMER,
        }),
      });
    });
  });

  describe("sign-up does not link guest orders by email alone", () => {
    const created = {
      id: "u2", email: "victim@example.com", name: "Mallory", phone: null, password: "h", role: Role.CUSTOMER, isActive: true,
      marketingConsent: false, marketingConsentAt: null, emailVerifiedAt: null, branchId: null, createdAt: new Date(), updatedAt: new Date(),
    };

    it("never calls linkGuestOrders; it emails a code instead", async () => {
      vi.mocked(db.user.findUnique).mockResolvedValueOnce(null);
      vi.mocked(db.user.create).mockResolvedValueOnce(created);
      sendVerificationCode.mockResolvedValueOnce({ sent: true });
      const res = await signUpAction({ email: "victim@example.com", password: "securepassw0rd", name: "Mallory" });
      expect(res.success).toBe(true);
      expect(linkGuestOrders).not.toHaveBeenCalled();
      expect(sendVerificationCode).toHaveBeenCalledWith({ id: "u2", email: "victim@example.com" });
    });

    it("still succeeds if the code email can't be sent", async () => {
      vi.mocked(db.user.findUnique).mockResolvedValueOnce(null);
      vi.mocked(db.user.create).mockResolvedValueOnce(created);
      sendVerificationCode.mockRejectedValueOnce(new Error("resend down"));
      const res = await signUpAction({ email: "victim@example.com", password: "securepassw0rd", name: "Mallory" });
      expect(res.success).toBe(true);
      expect(res.needsVerification).toBe(false);
      expect(linkGuestOrders).not.toHaveBeenCalled();
    });
  });

  describe("loginAction", () => {
    it("fails on empty password", async () => {
      const res = await loginAction({
        email: "test@example.com",
        password: "",
      });
      expect(res.success).toBe(false);
      expect(res.error).toBeDefined();
    });
  });
});
