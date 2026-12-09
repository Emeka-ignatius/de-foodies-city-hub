import NextAuth, { type DefaultSession } from "next-auth";
import { PrismaAdapter } from "@auth/prisma-adapter";
import CredentialsProvider from "next-auth/providers/credentials";
import { db } from "./lib/db";
import { Role } from "@prisma/client";
import { clear, hit, ipFrom, LIMITS } from "./lib/rate-limit";
import { passwordFingerprint } from "./lib/password-policy";

import bcrypt from "bcryptjs";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: Role;
    } & DefaultSession["user"];
  }

  interface User {
    role?: Role;
    /** Fingerprint of the password hash at sign-in (see lib/password-policy.ts) */
    pwFp?: string;
  }
}

// A real bcrypt hash of a random string. Compared against when the account doesn't exist, so a wrong email takes
// as long as a wrong password and response timing can't reveal which emails have accounts.
const DUMMY_HASH = "$2b$12$tMzqdMfBBLoE5JF9TxUxpezrUiV6YbUIZiGzRClvhO7nX4Sq43CqC";

/** Customers are re-checked against the database at most this often (staff on every request). */
const CUSTOMER_RECHECK_MS = 5 * 60 * 1000;

export const { handlers, auth, signIn, signOut } = NextAuth({
  // No fallback in production: a publicly known secret would let anyone forge a signed-in session (even an admin's).
  // With no secret set, Auth.js refuses to run, which fails closed.
  secret:
    process.env.AUTH_SECRET ||
    process.env.BETTER_AUTH_SECRET ||
    (process.env.NODE_ENV === "production" ? undefined : "de-foodies-city-hub-default-dev-secret-key"),
  adapter: PrismaAdapter(db),
  // 7 days, refreshed while in use. The default (30 days) leaves a stolen cookie useful for too long.
  session: { strategy: "jwt", maxAge: 7 * 24 * 60 * 60, updateAge: 24 * 60 * 60 },
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      // The limits live here, not in loginAction: /api/auth/callback/credentials can be called directly.
      async authorize(credentials, request) {
        const email = typeof credentials?.email === "string" ? credentials.email.trim().toLowerCase() : "";
        const password = typeof credentials?.password === "string" ? credentials.password : "";
        if (!email || !password || email.length > 254 || password.length > 256) return null;

        const ip = request?.headers ? ipFrom(request.headers) : "unknown";
        const accountKey = `login:acct:${email}`;
        if (!hit(`login:ip:${ip}`, LIMITS.loginPerIp) || !hit(accountKey, LIMITS.loginPerAccount)) return null;

        // Sign-up stores emails lower-cased, so look them up the same way ("Ada@x.com" must still work).
        const user = await db.user.findUnique({ where: { email } });

        // Always run one bcrypt compare, so "no such account" and "wrong password" take the same time.
        const isValid = await bcrypt.compare(password, user?.password ?? DUMMY_HASH);
        // Accounts without a password hash (e.g. not yet activated) cannot use credentials login.
        if (!user || !user.isActive || !user.password || !isValid) return null;

        clear(accountKey);
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          pwFp: passwordFingerprint(user.password),
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.pwFp = user.pwFp;
        token.checkedAt = Date.now();
        return token;
      }
      if (!token.id) return token;

      // Re-check the account so switching someone off, changing their role or resetting their password takes effect
      // straight away instead of when the token expires. Staff every request; customers every few minutes.
      const isStaff = token.role && token.role !== Role.CUSTOMER;
      const stale = Date.now() - Number(token.checkedAt ?? 0) > CUSTOMER_RECHECK_MS;
      if (isStaff || stale) {
        const current = await db.user.findUnique({
          where: { id: token.id as string },
          select: { role: true, isActive: true, password: true },
        });
        if (!current || !current.isActive) return null;
        // Password changed since this session signed in: end it. (Old tokens without a fingerprint are accepted
        // once and upgraded, so this release doesn't sign everyone out.)
        const fp = passwordFingerprint(current.password);
        if (token.pwFp && token.pwFp !== fp) return null;
        token.pwFp = fp;
        token.role = current.role;
        token.checkedAt = Date.now();
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = (token.role as Role) || Role.CUSTOMER;
      }
      return session;
    },
  },
});
