"use server";

import { z } from "zod";
import bcrypt from "bcryptjs";
import { db } from "../lib/db";
import { signIn, signOut } from "../auth";
import { AuthError } from "next-auth";
import { Role } from "@prisma/client";
import { resolvePostLoginPath } from "../lib/roles";

// ─────────────────────────────────────────────────────────────
// Validation Schemas
// ─────────────────────────────────────────────────────────────

const SignUpSchema = z.object({
  email: z.string().email("Please provide a valid email address."),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters long."),
  name: z.string().min(2, "Name must be at least 2 characters long."),
  phone: z.string().optional(),
});

const LoginSchema = z.object({
  callbackUrl: z.string().optional(),
  email: z.string().email("Please provide a valid email address."),
  password: z.string().min(1, "Password is required."),
});

export type AuthActionResult = {
  success: boolean;
  error?: string;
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
    const hashedPassword = await bcrypt.hash(password, 10);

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

    return {
      success: true,
      user: {
        id: newUser.id,
        email: newUser.email,
        name: newUser.name,
        role: newUser.role,
      },
    };
  } catch (error: unknown) {
    console.error("[signUpAction] Error:", error);
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to register account.",
    };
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
