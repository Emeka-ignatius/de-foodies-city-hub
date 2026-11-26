import NextAuth, { type DefaultSession } from "next-auth";
import { PrismaAdapter } from "@auth/prisma-adapter";
import CredentialsProvider from "next-auth/providers/credentials";
import { db } from "./lib/db";
import { Role } from "@prisma/client";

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
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  // No fallback in production: a publicly known secret would let anyone forge a signed-in session (even an admin's).
  // With no secret set, Auth.js refuses to run, which fails closed.
  secret:
    process.env.AUTH_SECRET ||
    process.env.BETTER_AUTH_SECRET ||
    (process.env.NODE_ENV === "production" ? undefined : "de-foodies-city-hub-default-dev-secret-key"),
  adapter: PrismaAdapter(db),
  session: { strategy: "jwt" },
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;
        // Sign-up stores emails lower-cased, so look them up the same way ("Ada@x.com" must still work).
        const user = await db.user.findUnique({
          where: { email: (credentials.email as string).trim().toLowerCase() },
        });
        if (!user || !user.isActive) return null;

        // Accounts without a password hash (e.g. OAuth-only) cannot use credentials login.
        if (!user.password) return null;
        const isValid = await bcrypt.compare(credentials.password as string, user.password);
        if (!isValid) return null;

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
      }
      // Staff sessions are re-checked against the database, so switching a person off (or changing their role)
      // takes effect straight away instead of when their login expires. Customers are not re-checked.
      if (!user && token.id && token.role && token.role !== Role.CUSTOMER) {
        const current = await db.user.findUnique({ where: { id: token.id as string }, select: { role: true, isActive: true } });
        if (!current || !current.isActive) return null;
        token.role = current.role;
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
