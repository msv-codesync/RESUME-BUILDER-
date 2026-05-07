import { z } from "zod";

export const experienceEntrySchema = z.object({
  title: z.string(),
  company: z.string(),
  location: z.string().optional(),
  startDate: z.string(),
  endDate: z.string(),
  bullets: z.array(z.string()),
});

export const educationEntrySchema = z.object({
  degree: z.string(),
  institution: z.string(),
  location: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  highlights: z.array(z.string()).optional(),
});

export const resumeDataSchema = z.object({
  fullName: z.string(),
  headline: z.string().optional(),
  location: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().optional(),
  links: z.array(z.string()).default([]),
  summary: z.string(),
  experience: z.array(experienceEntrySchema),
  education: z.array(educationEntrySchema),
  skillCategories: z.array(
    z.object({
      category: z.string(),
      items: z.array(z.string()),
    }),
  ),
  projects: z
    .array(
      z.object({
        name: z.string(),
        description: z.string(),
      }),
    )
    .optional(),
  certifications: z.array(z.string()).optional(),
  languages: z
    .array(
      z.object({
        language: z.string(),
        level: z.string().optional(),
      }),
    )
    .optional(),
});

export type ResumeData = z.infer<typeof resumeDataSchema>;

export const coverLetterDataSchema = z.object({
  recipientLine: z.string().optional(),
  date: z.string(),
  greeting: z.string(),
  paragraphs: z.array(z.string()),
  closing: z.string(),
  signatureName: z.string(),
});

export type CoverLetterData = z.infer<typeof coverLetterDataSchema>;
