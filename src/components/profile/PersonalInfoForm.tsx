"use client";

/**
 * PersonalInfoForm — Editable personal + contact + demographic + online links section.
 */

import React, { useState } from "react";
import { User, Mail, Phone, MapPin, Globe } from "lucide-react";
import { LinkedinIcon, GithubIcon } from "@/components/ui/Icons";
import { Card, CardContent } from "@/components/ui/Card";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Button } from "@/components/ui/Button";
import { SectionHeader } from "@/components/ui/SectionHeader";
import type { PersonalInfo, SocialLinks, ValidationErrors } from "@/types/profile";
import { validatePersonal, validateSocial, isValid } from "@/lib/validation/profileValidation";

interface PersonalInfoFormProps {
  personal: PersonalInfo;
  social: SocialLinks;
  onSave: (personal: PersonalInfo, social: SocialLinks) => void;
  defaultEditing?: boolean;
  saveLabel?: string;
  onDraftChange?: (personal: PersonalInfo, social: SocialLinks) => void;
}

export function PersonalInfoForm({
  personal,
  social,
  onSave,
  defaultEditing = false,
  saveLabel = "Save changes",
  onDraftChange,
}: PersonalInfoFormProps) {
  const [p, setP] = useState<PersonalInfo>(personal);
  const [s, setS] = useState<SocialLinks>(social);
  const [pErrors, setPErrors] = useState<ValidationErrors<PersonalInfo>>({});
  const [sErrors, setSErrors] = useState<ValidationErrors<SocialLinks>>({});
  const [editing, setEditing] = useState(defaultEditing);

  function updatePersonalDraft(nextP: PersonalInfo) {
    setP(nextP);
    onDraftChange?.(nextP, s);
  }

  function updateSocialDraft(nextS: SocialLinks) {
    setS(nextS);
    onDraftChange?.(p, nextS);
  }

  function handleSave() {
    const pe = validatePersonal(p);
    const se = validateSocial(s);
    setPErrors(pe);
    setSErrors(se);
    if (!isValid(pe) || !isValid(se)) return;
    onSave(p, s);
    if (!defaultEditing) {
      setEditing(false);
    }
  }

  function handleCancel() {
    setP(personal);
    setS(social);
    setPErrors({});
    setSErrors({});
    onDraftChange?.(personal, social);
    if (!defaultEditing) {
      setEditing(false);
    }
  }

  const field = (
    key: keyof PersonalInfo,
    label: string,
    opts?: {
      required?: boolean;
      placeholder?: string;
      icon?: React.ReactNode;
      type?: string;
    }
  ) => (
    <FormField label={label} error={pErrors[key]} required={opts?.required}>
      <Input
        type={opts?.type ?? "text"}
        value={(p[key] as string | undefined) ?? ""}
        onChange={(e) => updatePersonalDraft({ ...p, [key]: e.target.value })}
        disabled={!editing}
        error={!!pErrors[key]}
        placeholder={opts?.placeholder}
        icon={opts?.icon}
      />
    </FormField>
  );

  const socialField = (
    key: keyof SocialLinks,
    label: string,
    icon: React.ReactNode,
    placeholder: string
  ) => (
    <FormField label={label} error={sErrors[key]}>
      <Input
        value={(s[key] as string | undefined) ?? ""}
        onChange={(e) => updateSocialDraft({ ...s, [key]: e.target.value })}
        disabled={!editing}
        error={!!sErrors[key]}
        placeholder={placeholder}
        icon={icon}
      />
    </FormField>
  );

  return (
    <Card>
      <CardContent className="pt-6">
        <SectionHeader
          icon={<User size={18} />}
          title="Personal Information & Online Profiles"
          description="Your identity, contact details, optional demographics, and social links."
          action={
            editing ? (
              <div className="flex gap-2">
                {!defaultEditing && (
                  <Button size="sm" variant="outline" onClick={handleCancel}>Cancel</Button>
                )}
                <Button size="sm" onClick={handleSave}>{saveLabel}</Button>
              </div>
            ) : (
              <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>Edit</Button>
            )
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {field("firstName", "First Name", { required: true, placeholder: "First name" })}
          {field("middleName", "Middle Name", { placeholder: "Middle name (optional)" })}
          {field("lastName", "Last Name", { required: true, placeholder: "Last name" })}
          {field("fullName", "Full Name (Override)", { placeholder: "Auto-derived if blank" })}
          {field("professionalTitle", "Professional Title", {
            required: true,
            placeholder: "e.g. QA Automation Engineer",
          })}
          {field("email", "Email Address", {
            required: true,
            placeholder: "you@example.com",
            icon: <Mail size={15} />,
          })}
          {field("countryCode", "Country Code", { placeholder: "+91" })}
          {field("phone", "Phone Number", {
            placeholder: "+91 9876543210",
            icon: <Phone size={15} />,
          })}
          {field("location", "Location", {
            required: true,
            placeholder: "Delhi, India",
            icon: <MapPin size={15} />,
          })}
          {field("dateOfBirth", "Date of Birth", { type: "date" })}
          {field("gender", "Gender", { placeholder: "e.g. Male / Female / Prefer not to say" })}
          {field("nationality", "Nationality", { placeholder: "e.g. Indian" })}
          {field("maritalStatus", "Marital Status", { placeholder: "e.g. Single / Married" })}
        </div>

        <div className="mt-4">
          <FormField label="Professional Bio" hint="A short summary used in profiles and cover letters.">
            <Textarea
              value={p.bio}
              onChange={(e) => updatePersonalDraft({ ...p, bio: e.target.value })}
              disabled={!editing}
              rows={3}
              placeholder="Describe your expertise and what you're looking for..."
            />
          </FormField>
        </div>

        <div className="mt-6 pt-5 border-t border-zinc-100 dark:border-zinc-800">
          <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400 dark:text-zinc-500 mb-4">
            Online Profiles
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {socialField("linkedin", "LinkedIn URL", <LinkedinIcon size={15} />, "https://linkedin.com/in/username")}
            {socialField("github", "GitHub URL", <GithubIcon size={15} />, "https://github.com/username")}
            {socialField("portfolio", "Portfolio URL", <Globe size={15} />, "https://portfolio.dev")}
            {socialField("personalWebsite", "Personal Website", <Globe size={15} />, "https://yoursite.com")}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
