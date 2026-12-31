"use client";

import { useState } from "react";
import {
  AreaField,
  Banner,
  Card,
  FormProvider,
  ImagePreview,
  ListField,
  NumberField,
  SaveBar,
  SelectField,
  TextField,
  ToggleField,
  useUnsavedWarning,
} from "@/components/admin/form";
import { AdminApiError, adminFetch } from "@/lib/admin-api";
import { useDraft } from "@/lib/form-state";
import { useAdminResource } from "@/lib/use-admin-resource";
import { fieldErrors } from "@shared/form";
import { siteSchema, type SiteConfig } from "@shared/schema";

interface SiteResponse {
  site: SiteConfig;
  updatedAt: string;
}

export default function SitePage() {
  const { state, reload } = useAdminResource<SiteResponse>("/site");
  const [saved, setSaved] = useState<{ data: SiteResponse; at: number } | null>(null);

  if (state.status === "loading") return <p className="muted" role="status">Loading…</p>;
  if (state.status === "error") return <Banner>{state.message}</Banner>;
  const current = saved?.data ?? state.data;

  return (
    <>
      <div className="admin-pagehead">
        <div>
          <h1>Site settings</h1>
          <p className="muted">Text and settings used across the website.</p>
        </div>
      </div>
      <SiteForm
        key={current.updatedAt}
        initial={current.site}
        updatedAt={current.updatedAt}
        savedAt={saved?.at ?? null}
        onSaved={(data) => setSaved({ data, at: Date.now() })}
        onReload={() => {
          setSaved(null);
          reload();
        }}
      />
    </>
  );
}

function SiteForm({
  initial,
  updatedAt,
  savedAt,
  onSaved,
  onReload,
}: {
  initial: SiteConfig;
  updatedAt: string;
  savedAt: number | null;
  onSaved: (data: SiteResponse) => void;
  onReload: () => void;
}) {
  const { draft, set, reset, dirty } = useDraft(initial);
  const [attempted, setAttempted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ text: string; stale: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  useUnsavedWarning(dirty);

  const checked = siteSchema.safeParse(draft);
  const clientErrors = checked.success ? {} : fieldErrors(checked.error);
  const errors = { ...(attempted ? clientErrors : {}), ...serverErrors };
  const edit = (path: string, value: unknown) => {
    setServerErrors((e) => (path in e ? Object.fromEntries(Object.entries(e).filter(([k]) => k !== path)) : e));
    set(path, value);
  };

  async function save() {
    setAttempted(true);
    setServerErrors({});
    setMessage(null);
    if (!checked.success) return;
    setSaving(true);
    try {
      onSaved(await adminFetch<SiteResponse>("/site", { method: "PUT", body: { site: draft, updatedAt } }));
    } catch (err) {
      if (!(err instanceof AdminApiError)) throw err;
      setServerErrors(err.fields);
      setMessage({ text: err.message, stale: err.code === "conflict" });
    } finally {
      setSaving(false);
    }
  }

  const problems = Object.keys(errors).length;

  return (
    <FormProvider value={{ draft, set: edit, errors }}>
      <div className="admin-narrow" style={{ paddingBottom: 90 }}>
        {message && (
          <Banner>
            <span>{message.text}</span>
            {message.stale && (
              <button type="button" className="btn btn--outline btn--sm" onClick={onReload}>
                Reload
              </button>
            )}
          </Banner>
        )}
        {attempted && problems > 0 && !message && <Banner>Some fields need attention. They are marked below.</Banner>}

        <Card title="Shop">
          <ToggleField path="acceptingOrders" label="Accepting orders" hint="Turn off to pause checkout. The website stays open for browsing." />
          <TextField path="pausedMessage" label="Message while paused" />
          <TextField path="announcement" label="Announcement bar" hint="Shown at the top of every page. Leave blank to hide it." />
          <TextField path="leadTime" label="Lead time" hint="Shown in order confirmations." />
          <NumberField path="shippingFlat" label="Standard shipping price" prefix="$" decimals={2} hint="Products can override this." />
          <TextField path="shop.intro" label="Core range intro" />
        </Card>

        <Card title="General">
          <TextField path="name" label="Business name" />
          <TextField path="tagline" label="Tagline" />
          <AreaField path="description" label="Description" rows={3} hint="Used by search engines and when the site is shared." />
          <TextField path="url" label="Website address" />
          <TextField path="contactEmail" label="Contact email" type="email" />
        </Card>

        <Card title="Homepage">
          <AreaField path="hero.title" label="Headline" rows={2} hint="Press Enter for a line break." />
          <AreaField path="hero.subtitle" label="Subheading" rows={2} />
          <ImagePreview imageKey={draft.hero.image} label="Banner image" slot="hero" onChange={(k) => edit("hero.image", k)} />
          <SelectField
            path="home.range"
            label="Range shown on the homepage"
            options={[
              { value: "seasonal", label: "Seasonal", disabled: !draft.rangePages.seasonalEnabled },
              { value: "normal", label: "Core", disabled: !draft.rangePages.coreEnabled },
            ]}
          />
          <ToggleField path="home.showRangeButtons" label="Show range buttons" hint="The Core and Seasonal button section appears only while both range pages are enabled." />
          <TextField path="home.everydayHeading" label="Core range name" hint="Used on the Core page and its navigation links." />
          <TextField path="home.seasonalHeading" label="Seasonal range name" hint="Used on Seasonal navigation links." />
          <TextField path="seasonal.keyword" label="Current season" hint="For example “Christmas”." />
          <TextField path="home.seasonalPageHeading" label="Seasonal page heading" hint="{keyword} is replaced by the current season." />
          <AreaField path="seasonal.intro" label="Seasonal page intro" rows={2} />
          <TextField path="home.storyHeading" label="Story heading" />
          <AreaField path="home.storyBody" label="Story text" rows={6} hint="Press Enter twice to start a new paragraph." />
          <div className="admin-row">
            <TextField path="home.storyCtaLabel" label="Story link text" />
            <TextField path="home.storyCtaHref" label="Story link address" />
          </div>
          <ImagePreview imageKey={draft.home.storyImage} label="Story image" slot="story" onChange={(k) => edit("home.storyImage", k)} />
        </Card>

        <Card title="About page">
          <TextField path="about.storyLabel" label="Story label" />
          <TextField path="about.storyHeading" label="Story heading" />
          <AreaField path="about.storyBody" label="Story text" rows={10} hint="Each new line starts a new paragraph." />
          <ImagePreview imageKey={draft.about.storyImage} label="Story image" slot="story" onChange={(k) => edit("about.storyImage", k)} />
          <ListField path="about.quote" label="Quote lines" itemName="Line" addLabel="Add a line" newItem={() => ""} min={1}>
            {(i) => <AreaField path={`about.quote.${i}`} label="Text" rows={2} />}
          </ListField>
          <TextField path="about.aboutLabel" label="About label" />
          <TextField path="about.aboutHeading" label="About heading" />
          <AreaField path="about.aboutBody" label="About text" rows={4} />
          <TextField path="about.whatWeDoLabel" label="What we do label" />
          <ListField path="about.whatWeDo" label="What we do" itemName="Item" addLabel="Add an item" newItem={() => ({ title: "", body: "" })}>
            {(i) => (
              <>
                <TextField path={`about.whatWeDo.${i}.title`} label="Title" />
                <AreaField path={`about.whatWeDo.${i}.body`} label="Text" rows={3} />
              </>
            )}
          </ListField>
        </Card>

        <Card title="Links">
          <ToggleField path="rangePages.coreEnabled" label="Show Core page" hint="Hiding Core pauses its products and removes its menu links. Its direct URL will still work." />
          <ToggleField path="rangePages.seasonalEnabled" label="Show Seasonal page" hint="Hiding Seasonal pauses its products and removes its menu links. Its direct URL will still work." />
          <ListField path="nav" label="Other menu links" itemName="Link" addLabel="Add a menu link" newItem={() => ({ label: "", href: "/" })}>
            {(i) => (
              <div className="admin-row">
                <TextField path={`nav.${i}.label`} label="Text" />
                <TextField path={`nav.${i}.href`} label="Address" hint="A page like /about, or a full https:// link." />
              </div>
            )}
          </ListField>
          <ListField path="footerLinks" label="Footer" itemName="Link" addLabel="Add a footer link" newItem={() => ({ label: "", href: "/" })}>
            {(i) => (
              <div className="admin-row">
                <TextField path={`footerLinks.${i}.label`} label="Text" />
                <TextField path={`footerLinks.${i}.href`} label="Address" />
              </div>
            )}
          </ListField>
          <ListField path="social" label="Social media" itemName="Link" addLabel="Add a social link" newItem={() => ({ label: "", href: "https://" })}>
            {(i) => (
              <div className="admin-row">
                <TextField path={`social.${i}.label`} label="Name" />
                <TextField path={`social.${i}.href`} label="Address" />
              </div>
            )}
          </ListField>
        </Card>

        <Card title="Instagram page">
          <TextField path="instagram.handle" label="Username" hint="Without the @." />
          <AreaField path="instagram.intro" label="Intro" rows={2} />
        </Card>

        <Card title="Email alerts">
          <ToggleField
            path="newsletter.enabled"
            label="Show email signup"
            hint="Shows the signup bar in the footer, the paused-orders alert signup, and the optional opt-in checkbox in the cart."
          />
          <TextField path="newsletter.heading" label="Heading" />
          <AreaField path="newsletter.intro" label="Intro" rows={2} />
        </Card>
      </div>

      <SaveBar
        dirty={dirty}
        saving={saving}
        savedAt={savedAt}
        onSave={save}
        onDiscard={() => {
          reset();
          setAttempted(false);
          setServerErrors({});
          setMessage(null);
        }}
        blocked={attempted && problems > 0 ? "Some fields need attention" : undefined}
      />
    </FormProvider>
  );
}
