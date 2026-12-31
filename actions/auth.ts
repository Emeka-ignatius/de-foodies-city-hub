"use server";

import { z } from "zod";
import bcrypt from "bcryptjs";
import { db } from "../lib/db";
import { signIn, signOut } from "../auth";
import { AuthError } from "next-auth";
import { Role } from "@prisma/client";
import { resolvePostLoginPath } from "../lib/roles";
import { BCRYPT_ROUNDS, PasswordSchema } from "../lib/password-policy";
import { clientIp, hit, LIMITS } from "../lib/rate-limit";

// ─────────────────────────────────────────────────────────────
// Validation Schemas
// ─────────────────────────────────────────────────────────────

// .strict(): anything beyond these fields (role, isAdmin, isActive…) is refused outright, never stored.
const SignUpSchema = z
  .object({
    email: z.string().trim().max(254).email("Please provide a valid email address."),
    password: PasswordSchema,
    name: z.string().trim().min(2, "Name must be at least 2 characters long.").max(80, "That name is too long."),
    phone: z.string().trim().max(25).optional(),
  })
  .strict();

const LoginSchema = z.object({
  callbackUrl: z.string().max(500).optional(),
  email: z.string().max(254).email("Please provide a valid email address."),
  password: z.string().min(1, "Password is required.").max(256),
});

export type AuthActionResult = {
  success: boolean;
  error?: string;
  /** Sign-up only: a 6-digit code was emailed and the person can enter it to confirm their email. */
  needsVerification?: boolean;
  /** Where the client should navigate after a successful login (role-aware). */
  redirectTo?: string;
  user?: {
    id: string;
    email: string;
    name: string | null;
    role: Role;
  };
};

/**
 * Register a new user account and optionally sign them in.
 */
export async function signUpAction(
  input: z.infer<typeof SignUpSchema>
): Promise<AuthActionResult> {
  try {
    if (!hit(`signup:ip:${await clientIp()}`, LIMITS.signUpPerIp)) {
      return { success: false, error: "Too many sign-up attempts. Please try again later." };
    }
    const validated = SignUpSchema.safeParse(input);
    if (!validated.success) {
      return {
        success: false,
        error: validated.error.issues?.[0]?.message || "Invalid input data.",
      };
    }

    const { email, password, name, phone } = validated.data;

    // Check existing user
    const existingUser = await db.user.findUnique({
      where: { email: email.toLowerCase().trim() },
    });

    if (existingUser) {
      return {
        success: false,
        error: "An account with this email already exists.",
      };
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, BCRYPT_ROUNDS);

    // Create user
    const newUser = await db.user.create({
      data: {
        email: email.toLowerCase().trim(),
        name: name.trim(),
        phone: phone?.trim() || null,
        password: hashedPassword,
        // Public sign-up is always CUSTOMER; staff roles are granted by admins/seed only.
        role: Role.CUSTOMER,
      },
    });
    // Sign-up doesn't prove the email is theirs, so earlier guest orders are NOT linked here. We email a 6-digit code
    // instead; they are linked once it is entered (actions/email-verification.ts).
    let needsVerification = false;
    try {
      const { sendVerificationCode } = await import("../lib/email-verification");
      needsVerification = (await sendVerificationCode({ id: newUser.id, email: newUser.email })).sent;
    } catch (err) {
      console.error("[signUpAction] sending verification code failed:", err);
    }
    const { emailWelcome } = await import("../lib/order-emails");
    await emailWelcome({ id: newUser.id, email: newUser.email, name: newUser.name });

    return {
      success: true,
      needsVerification,
      user: {
        id: newUser.id,
        email: newUser.email,
        name: newUser.name,
        role: newUser.role,
      },
    };
  } catch (error: unknown) {
    console.error("[signUpAction] Error:", error);
    // Never send internal error text (database messages, stack details) to the browser.
    return { success: false, error: "Failed to register account. Please try again." };
  }
}

/**
 * Sign in an existing user with email and password.
 */
export async function loginAction(
  input: z.infer<typeof LoginSchema>
): Promise<AuthActionResult> {
  try {
    const validated = LoginSchema.safeParse(input);
    if (!validated.success) {
      return {
        success: false,
        error: validated.error.issues?.[0]?.message || "Invalid login input.",
      };
    }

    const { email, password, callbackUrl } = validated.data;

    await signIn("credentials", {
      email: email.toLowerCase().trim(),
      password,
      redirect: false,
    });

    const account = await db.user.findUnique({
      where: { email: email.toLowerCase().trim() },
      select: { role: true },
    });
    return { success: true, redirectTo: resolvePostLoginPath(account?.role, callbackUrl) };
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      switch (error.type) {
        case "CredentialsSignin":
          return {
            success: false,
            error: "Invalid email or password.",
          };
        default:
          return {
            success: false,
            error: "Authentication failed. Please try again.",
          };
      }
    }

    const errorMessage =
      error instanceof Error ? error.message : "Unexpected error during login.";
    if (errorMessage.includes("NEXT_REDIRECT")) {
      throw error;
    }

    return {
      success: false,
      error: "Invalid credentials or account not found.",
    };
  }
}

/**
 * Sign out the current user session.
 */
export async function logoutAction(): Promise<void> {
  await signOut({ redirectTo: "/" });
}
