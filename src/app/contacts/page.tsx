"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  Mail,
  Pencil,
  Phone,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FilterPill, PageHeader, QuickActionPill } from "@/components/ui/GlassKit";
import { ContactFormModal } from "@/components/contacts/ContactFormModal";
import { LinkedinIcon } from "@/components/ui/Icons";
import { applicationStorage } from "@/lib/storage/applicationStorage";
import {
  toIsoDate,
  workspaceStorage,
  type NewContactInput,
} from "@/lib/storage/workspaceStorage";
import { useClientNow } from "@/components/ui/useClientNow";
import type { ContactRecord } from "@/types/interview";
import type { TrackedJobApplication } from "@/types/application";
import { toSafeHttpUrl } from "@/utils";

const AVATAR_GRADIENTS = [
  "hero-card-amber",
  "hero-card-pink",
  "hero-card-teal",
];

export default function ContactsPage() {
  const [contacts, setContacts] = useState<ContactRecord[]>([]);
  const [applications, setApplications] = useState<TrackedJobApplication[]>([]);
  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "followup">("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ContactRecord | null>(null);

  const clientNow = useClientNow();
  const todayIso = clientNow ? toIsoDate(clientNow) : "";

  const reload = async () => {
    const [cnts, apps] = await Promise.all([
      workspaceStorage.listContacts(),
      applicationStorage.listApplications(),
    ]);
    setContacts(cnts);
    setApplications(apps);
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      workspaceStorage.listContacts().catch(() => []),
      applicationStorage.listApplications().catch(() => []),
    ]).then(([cnts, apps]) => {
      if (!active) return;
      setContacts(cnts);
      setApplications(apps);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (data: NewContactInput) => {
    if (editing) {
      await workspaceStorage.updateContact(editing.id, data);
    } else {
      await workspaceStorage.addContact(data);
    }
    await reload();
  };

  const handleDelete = async (id: string) => {
    await workspaceStorage.deleteContact(id);
    await reload();
  };

  const followUpsDue = useMemo(
    () =>
      todayIso
        ? contacts.filter((c) => Boolean(c.followUpDate) && c.followUpDate <= todayIso)
        : [],
    [contacts, todayIso]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (
        filterMode === "followup" &&
        !(todayIso && c.followUpDate && c.followUpDate <= todayIso)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.company.toLowerCase().includes(q) ||
        c.role.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
      );
    });
  }, [contacts, search, filterMode, todayIso]);

  return (
    <div className="space-y-6 soft-fade-in">
      <PageHeader
        title="Contacts"
        subtitle={
          followUpsDue.length > 0
            ? `${followUpsDue.length} follow-up${followUpsDue.length === 1 ? "" : "s"} due across your recruiter and referral network.`
            : "Keep recruiters, hiring managers, and referrals linked to your applications."
        }
        actions={
          <QuickActionPill
            label="Add contact"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
          />
        }
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#6B7280] absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, company, role, or email..."
            className="w-full pl-11 pr-4 py-2.5 text-sm rounded-full border border-black/[0.08] dark:border-white/12 bg-white/75 dark:bg-white/[0.06] text-[#1A1A1A] dark:text-[#F6F4F8] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-pink-400/25"
          />
        </div>
        <div className="flex items-center gap-2">
          <FilterPill
            label="All Contacts"
            count={contacts.length}
            active={filterMode === "all"}
            onClick={() => setFilterMode("all")}
          />
          <FilterPill
            label="Follow-up due"
            count={followUpsDue.length}
            active={filterMode === "followup"}
            onClick={() => setFilterMode("followup")}
            onDismiss={() => setFilterMode("all")}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <Card key={`empty-${filterMode}`} className="p-12 text-center space-y-3 tab-liquid-enter">
          <div className="h-12 w-12 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] mx-auto flex items-center justify-center text-[#6B7280]">
            <Users className="w-5 h-5" />
          </div>
          <p className="text-sm font-bold text-[#1A1A1A] dark:text-white">
            {contacts.length === 0
              ? "No contacts saved yet"
              : "No contacts match this view"}
          </p>
          <p className="text-xs text-[#6B7280] dark:text-[#A4A0B2]">
            Add a recruiter or referral to track follow-ups and connect them to applications.
          </p>
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
          >
            + Add contact
          </Button>
        </Card>
      ) : (
        <div key={`grid-${filterMode}`} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 tab-liquid-enter">
          {filtered.map((contact, idx) => {
            const safeLinkedin = toSafeHttpUrl(contact.linkedin);
            const linkedApp = contact.linkedApplicationId
              ? applications.find((a) => a.id === contact.linkedApplicationId)
              : undefined;
            const initials = contact.name
              .split(/\s+/)
              .map((part) => part[0] ?? "")
              .join("")
              .slice(0, 2)
              .toUpperCase();
            const isDue =
              Boolean(todayIso) && Boolean(contact.followUpDate) && contact.followUpDate <= todayIso;

            return (
              <Card
                key={contact.id}
                className="p-5 flex flex-col justify-between gap-4 hover:-translate-y-0.5 transition-all duration-200"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`h-11 w-11 rounded-2xl ${
                          AVATAR_GRADIENTS[idx % AVATAR_GRADIENTS.length]
                        } flex items-center justify-center font-extrabold text-xs shrink-0`}
                      >
                        {initials || "?"}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-[#1A1A1A] dark:text-white truncate">
                          {contact.name}
                        </h3>
                        <p className="text-xs text-[#6B7280] dark:text-[#A4A0B2] truncate">
                          {contact.role ? `${contact.role} · ` : ""}
                          {contact.company}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(contact);
                          setModalOpen(true);
                        }}
                        className="glass-icon-btn h-8 w-8 rounded-full flex items-center justify-center text-[#4B5563] dark:text-[#C5C0D4] cursor-pointer"
                        aria-label="Edit contact"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(contact.id)}
                        className="glass-icon-btn h-8 w-8 rounded-full flex items-center justify-center text-rose-600 cursor-pointer"
                        aria-label="Delete contact"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs text-[#4B5563] dark:text-[#C5C0D4]">
                    {contact.email && (
                      <a
                        href={`mailto:${contact.email}`}
                        className="flex items-center gap-2 hover:text-[#1A1A1A] dark:hover:text-white truncate"
                      >
                        <Mail className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />
                        <span className="truncate">{contact.email}</span>
                      </a>
                    )}
                    {contact.phone && (
                      <div className="flex items-center gap-2">
                        <Phone className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />
                        <span>{contact.phone}</span>
                      </div>
                    )}
                    {safeLinkedin && (
                      <a
                        href={safeLinkedin}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 text-[#A33672] dark:text-[#F9A8D4] font-semibold hover:underline"
                      >
                        <LinkedinIcon size={13} />
                        <span>LinkedIn Profile</span>
                      </a>
                    )}
                  </div>

                  {contact.notes && (
                    <p className="text-xs text-[#6B7280] dark:text-[#A4A0B2] line-clamp-2">
                      {contact.notes}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-black/[0.05] dark:border-white/[0.08]">
                  {contact.followUpDate ? (
                    <Badge variant={isDue ? "warning" : "outline"}>
                      <Clock className="w-3 h-3" />
                      {isDue ? "Due " : "Follow up "}
                      {contact.followUpDate}
                    </Badge>
                  ) : (
                    <span className="text-[11px] text-[#9CA3AF]">No reminder</span>
                  )}

                  {linkedApp && (
                    <Link
                      href={`/applications/detail?id=${encodeURIComponent(linkedApp.id)}`}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1A1A1A] dark:text-white hover:underline truncate"
                    >
                      <span>{linkedApp.companyName}</span>
                      <ArrowRight className="w-3 h-3 shrink-0" />
                    </Link>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <ContactFormModal
          initial={editing}
          applications={applications}
          onSave={handleSave}
          onClose={() => {
            setModalOpen(false);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}
