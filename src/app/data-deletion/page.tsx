import type { Metadata } from "next";
import Link from "next/link";
import { ContactEmail, LegalPage, LegalSection } from "@/components/site/legal-page";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Data deletion",
  description: "How to delete your data from the CRM, including data received from Facebook and Instagram.",
};

export default function DataDeletionPage() {
  return (
    <LegalPage
      title="Data deletion"
      intro={`How to delete personal data held in the CRM operated by ${LEGAL.operator}, including data received from Facebook and Instagram.`}
    >
      <LegalSection title="If you submitted a form or lead ad">
        <ol>
          <li>
            Email <ContactEmail /> with the subject &ldquo;Data deletion request&rdquo;.
          </li>
          <li>Include the name of the business you contacted and the phone number or email address you gave it.</li>
          <li>We may ask you to confirm that the details are yours. Please don&apos;t send passwords or ID documents.</li>
        </ol>
        <p>You can also ask the business directly, as it can delete your record from its CRM.</p>
      </LegalSection>

      <LegalSection title="If you connected a Facebook Page">
        <ol>
          <li>
            Sign in to the CRM and open <strong>Settings → Integrations / API</strong>.
          </li>
          <li>
            Open the menu next to the Meta connection and choose <strong>Delete</strong>. This removes the stored Page access token
            and any leads still waiting to be imported.
          </li>
          <li>
            To remove the app&apos;s access from Facebook as well, open your Facebook settings, find{" "}
            <strong>Business integrations</strong> and remove the app.
          </li>
        </ol>
        <p>Leads already received stay in the CRM. Delete them individually, delete the project or email us.</p>
      </LegalSection>

      <LegalSection title="If you have a CRM account">
        <p>
          A project owner can delete the whole project, including its leads, customers, appointments and connections, under{" "}
          <strong>Settings → Project profile</strong>. To delete only your own account, email <ContactEmail /> from the address on
          the account.
        </p>
      </LegalSection>

      <LegalSection title="What happens next">
        <p>
          We&apos;ll complete valid requests within 30 days and email you when it&apos;s done. If we have to keep something by law,
          we&apos;ll tell you. Copies in backups may take a little longer to expire.
        </p>
        <p>
          Read our{" "}
          <Link href="/privacy" className="font-medium text-[#0f766e] hover:underline dark:text-primary">
            privacy policy
          </Link>{" "}
          for more about how we handle data.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
