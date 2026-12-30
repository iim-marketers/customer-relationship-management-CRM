import type { Metadata } from "next";
import Link from "next/link";
import { ContactEmail, LegalPage, LegalSection } from "@/components/site/legal-page";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "What personal data the CRM collects, how it is used and how to have it deleted.",
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      intro={`This CRM is operated by ${LEGAL.operator} ("we"). Businesses use it to manage their enquiries, customers and appointments. This policy explains what personal data the CRM handles and what we do with it.`}
    >
      <LegalSection title="Whose data we handle">
        <ul>
          <li>
            <strong>CRM users:</strong> people who sign in to the CRM. We decide how their account data is used.
          </li>
          <li>
            <strong>Leads and customers:</strong> people who contact a business that uses the CRM. That business decides how their
            data is used, and we store and process it on the business&apos;s behalf.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="What we collect">
        <ul>
          <li>
            <strong>Account details:</strong> name, username, email address, password (stored in hashed form), role and business
            details.
          </li>
          <li>
            <strong>Leads and customers:</strong> name, phone number, email address, form answers, notes, enquiry source,
            appointments, tasks, call history and any call recordings the business adds.
          </li>
          <li>
            <strong>Website form submissions:</strong> the details entered, plus a one-way hash of the sender&apos;s IP address, used
            to limit spam.
          </li>
          <li>
            <strong>Technical data:</strong> our hosting providers may log IP addresses, browser details and requests to run and
            secure the service.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Data from Facebook and Instagram">
        <p>
          A business can connect its Facebook Page to receive leads from its Facebook and Instagram lead ads. When it does, we
          receive:
        </p>
        <ul>
          <li>The names and IDs of the Pages the person connecting can manage, so they can choose one.</li>
          <li>An access token for the chosen Page, which we store encrypted.</li>
          <li>
            The answers people submit in that Page&apos;s lead forms, such as name, phone number and email address, along with the
            related lead, form, ad and campaign details.
          </li>
        </ul>
        <p>
          We use this data only to deliver leads to the business that owns the connection and keep the connection working. We
          don&apos;t sell it, use it for our own advertising or share it with other businesses using the CRM. We don&apos;t receive
          Facebook passwords or post to Pages.
        </p>
      </LegalSection>

      <LegalSection title="How we use data">
        <ul>
          <li>To provide the CRM, including lead capture, follow-ups, appointments and reports.</li>
          <li>To sign users in, send password reset codes and answer support requests.</li>
          <li>To prevent spam and misuse, and to fix problems.</li>
          <li>To meet legal obligations.</li>
        </ul>
        <p>We don&apos;t sell personal data.</p>
      </LegalSection>

      <LegalSection title="Who can see it">
        <ul>
          <li>Members of the business&apos;s own CRM project, according to their role.</li>
          <li>
            Service providers that run the CRM for us: Supabase (database, sign-in and file storage), Vercel (hosting) and Resend
            (email). They may process data outside your country.
          </li>
          <li>Meta, when a business connects a Facebook Page.</li>
          <li>Authorities, when the law requires it.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Cookies">
        <p>
          We use cookies to keep users signed in, complete the Facebook connection and remember display settings. We don&apos;t use
          advertising or analytics cookies.
        </p>
      </LegalSection>

      <LegalSection title="Security">
        <p>
          Data is sent over encrypted connections, each project&apos;s records are kept separate through database access rules, and
          Facebook access tokens are encrypted. No system is completely secure, but we work to protect your data.
        </p>
      </LegalSection>

      <LegalSection title="How long we keep it">
        <p>
          We keep CRM records until the business deletes them or deletes its project. Deleting a Facebook connection removes its
          stored access token. Leads already received stay in the CRM until they are deleted. Some data may remain in backups
          and logs for a limited time, or longer where the law requires it.
        </p>
      </LegalSection>

      <LegalSection title="Your choices">
        <p>
          You can ask to see, correct or delete your personal data. If you submitted a form to a business, you can contact that
          business directly or contact us and we&apos;ll work with it on your request. See{" "}
          <Link href="/data-deletion" className="font-medium text-[#0f766e] hover:underline dark:text-primary">
            how to delete your data
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="Changes and contact">
        <p>
          We&apos;ll update this page and its date when this policy changes. For questions or requests, email {LEGAL.operator} at{" "}
          <ContactEmail />.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
