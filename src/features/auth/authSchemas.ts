import { z } from 'zod';

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const emailField = z
  .string()
  .trim()
  .min(1, 'Enter your email address.')
  .max(254, 'Email address is too long.')
  .regex(EMAIL_RE, 'Enter a valid email address.');

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, 'Enter your password.'),
});

export type LoginValues = z.infer<typeof loginSchema>;

export const signUpSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(1, 'Enter the name your friends will see.')
      .max(50, 'Display name must be 50 characters or fewer.'),
    email: emailField,
    password: z
      .string()
      .min(8, 'Use at least 8 characters.')
      .max(72, 'Password must be 72 characters or fewer.'),
    confirmPassword: z.string().min(1, 'Re-enter your password.'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export type SignUpValues = z.infer<typeof signUpSchema>;

export const forgotPasswordSchema = z.object({
  email: emailField,
});

export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, 'Use at least 8 characters.')
      .max(72, 'Password must be 72 characters or fewer.'),
    confirmPassword: z.string().min(1, 'Re-enter your password.'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;

export const groupNameSchema = z
  .string()
  .trim()
  .min(1, 'Give the group a name.')
  .max(60, 'Group name must be 60 characters or fewer.');

export const createGroupSchema = z.object({
  name: groupNameSchema,
  currency: z.enum(['TOMAN', 'USD', 'EUR']),
});

export type CreateGroupValues = z.infer<typeof createGroupSchema>;

export const renameGroupSchema = z.object({
  name: groupNameSchema,
});

export type RenameGroupValues = z.infer<typeof renameGroupSchema>;

export const displayNameSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, 'Display name cannot be empty.')
    .max(50, 'Display name must be 50 characters or fewer.'),
});

export type DisplayNameValues = z.infer<typeof displayNameSchema>;
