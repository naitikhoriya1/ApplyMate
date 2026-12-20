import test from "node:test";
import assert from "node:assert/strict";
import { MemoryStorageAdapter } from "../src/lib/storage/adapters/MemoryStorageAdapter.ts";
import {
  WorkspaceStorageService,
  buildSparklineSeries,
  buildWeeklyApplicationBuckets,
  computePipelineMetrics,
  validateContactInput,
  validateInterviewInput,
} from "../src/lib/storage/workspaceStorage.ts";
import type { TrackedJobApplication } from "../src/types/application.ts";

test("validateInterviewInput enforces required fields, date format, and safe URLs", () => {
  assert.equal(
    validateInterviewInput({
      companyName: "Stripe",
      jobTitle: "Engineer",
      date: "2026-12-22",
      meetingLink: "https://meet.google.com/abc",
    }).valid,
    true
  );

  assert.equal(
    validateInterviewInput({
      companyName: "",
      jobTitle: "Engineer",
      date: "2026-12-22",
    }).valid,
    false
  );

  assert.equal(
    validateInterviewInput({
      companyName: "Stripe",
      jobTitle: "Engineer",
      date: "22-12-2026",
    }).valid,
    false
  );

  assert.equal(
    validateInterviewInput({
      companyName: "Stripe",
      jobTitle: "Engineer",
      date: "2026-12-22",
      meetingLink: "javascript:alert(1)",
    }).valid,
    false
  );
});

test("validateContactInput enforces required fields and safe LinkedIn URLs", () => {
  assert.equal(
    validateContactInput({
      name: "Maya Patel",
      company: "Figma",
      linkedin: "https://linkedin.com/in/maya",
      followUpDate: "2026-12-25",
    }).valid,
    true
  );

  assert.equal(
    validateContactInput({
      name: "Maya",
      company: "Figma",
      linkedin: "ftp://bad.example.com",
    }).valid,
    false
  );
});

test("WorkspaceStorageService handles interview and contact CRUD", async () => {
  const adapter = new MemoryStorageAdapter();
  const service = new WorkspaceStorageService(adapter);

  const created = await service.addInterview({
    companyName: "Linear",
    jobTitle: "Frontend Engineer",
    date: "2026-12-28",
    time: "14:00",
    type: "Technical",
    status: "Scheduled",
    meetingLink: "https://zoom.us/j/123",
  });
  assert.equal(created.companyName, "Linear");
  assert.equal((await service.listInterviews()).length, 1);

  const updated = await service.updateInterview(created.id, { status: "Completed" });
  assert.equal(updated.status, "Completed");

  await service.deleteInterview(created.id);
  assert.equal((await service.listInterviews()).length, 0);

  const contact = await service.addContact({
    name: "Alex Rivera",
    company: "Linear",
    role: "Recruiter",
    email: "alex@linear.app",
  });
  assert.equal((await service.listContacts()).length, 1);

  const updatedContact = await service.updateContact(contact.id, {
    followUpDate: "2026-12-24",
  });
  assert.equal(updatedContact.followUpDate, "2026-12-24");

  await service.deleteContact(contact.id);
  assert.equal((await service.listContacts()).length, 0);
});

test("buildSparklineSeries, weekly buckets, and computePipelineMetrics aggregate accurately", () => {
  const ref = new Date("2026-12-20T12:00:00Z");
  const spark = buildSparklineSeries(
    [
      "2026-12-19",
      "2026-12-18",
      "2026-12-18",
      "2026-12-10",
    ],
    ref
  );
  assert.equal(spark.thisWeekTotal, 3);
  assert.equal(spark.previousWeekTotal, 1);
  assert.equal(spark.direction, "up");
  assert.equal(spark.deltaPercent, 200);

  const apps: TrackedJobApplication[] = [
    {
      id: "1",
      companyName: "A",
      jobTitle: "Eng",
      applicationUrl: "",
      applicationDate: "2026-12-01",
      resumeUsed: "r1.pdf",
      status: "Applied",
      notes: "",
      submittedConfirmed: true,
      createdAt: "2026-12-01T00:00:00Z",
      updatedAt: "2026-12-01T00:00:00Z",
    },
    {
      id: "2",
      companyName: "B",
      jobTitle: "Eng",
      applicationUrl: "",
      applicationDate: "2026-12-18",
      resumeUsed: "r1.pdf",
      status: "Interview",
      notes: "",
      submittedConfirmed: true,
      createdAt: "2026-12-18T00:00:00Z",
      updatedAt: "2026-12-18T00:00:00Z",
    },
    {
      id: "3",
      companyName: "C",
      jobTitle: "Eng",
      applicationUrl: "",
      applicationDate: "2026-12-19",
      resumeUsed: "r2.pdf",
      status: "Offer",
      notes: "",
      submittedConfirmed: true,
      createdAt: "2026-12-19T00:00:00Z",
      updatedAt: "2026-12-19T00:00:00Z",
    },
    {
      id: "4",
      companyName: "D",
      jobTitle: "Eng",
      applicationUrl: "",
      applicationDate: "2026-12-15",
      resumeUsed: "r2.pdf",
      status: "Rejected",
      notes: "",
      submittedConfirmed: true,
      createdAt: "2026-12-15T00:00:00Z",
      updatedAt: "2026-12-15T00:00:00Z",
    },
  ];

  const metrics = computePipelineMetrics(apps, ref);
  assert.equal(metrics.total, 4);
  assert.equal(metrics.active, 2);
  assert.equal(metrics.confirmed, 4);
  assert.equal(metrics.responseRate, 50);
  assert.equal(metrics.interviewRate, 50);
  assert.equal(metrics.offerRate, 50);
  assert.equal(metrics.followUpsDue.length, 1);
  assert.equal(metrics.followUpsDue[0].id, "1");

  const buckets = buildWeeklyApplicationBuckets(apps, 8, ref);
  assert.equal(buckets.length, 8);
  assert.equal(
    buckets.reduce((sum, b) => sum + b.count, 0),
    4
  );
});
