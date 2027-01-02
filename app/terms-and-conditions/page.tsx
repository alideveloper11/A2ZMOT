import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/Navbar/Navbar";
import { Footer } from "@/components/Footer/Footer";
import { contactPageData } from "@/data/contact";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Terms and Conditions | A2Z MOT Testing",
  description: "Terms and conditions for vehicle repairs, servicing, MOT testing and other services provided by A2z MOT Testing LTD.",
};

type TermsSection = { id: string; title: string; items?: string[]; paragraphs?: string[] };

const sections: TermsSection[] = [
  {
    id: "booking-and-vehicle-drop-off",
    title: "Booking and Vehicle Drop-Off",
    items: [
      "All bookings are subject to availability.",
      "Customers must provide accurate vehicle details and contact information.",
      "Customers must inform the Garage of any known faults, warning lights, previous repairs or relevant vehicle issues.",
      "Vehicles must be collected at the agreed time, unless otherwise arranged.",
      "The Garage reserves the right to reschedule appointments where necessary.",
    ],
  },
  {
    id: "estimates-and-authorisation-of-work",
    title: "Estimates and Authorisation of Work",
    items: [
      "The Garage will provide an estimate or quotation before carrying out work where reasonably possible.",
      "Estimates are not guaranteed final prices if additional faults or work are discovered.",
      "No additional chargeable work will be carried out without the Customer's authorisation, except where otherwise agreed.",
      "The Customer will be informed if additional repairs are required.",
    ],
  },
  {
    id: "vehicle-repairs-and-servicing",
    title: "Vehicle Repairs and Servicing",
    items: [
      "All work will be carried out with reasonable care and skill.",
      "The Garage will make reasonable efforts to complete work within the estimated timeframe.",
      "Completion times may change due to parts availability, unexpected faults or circumstances beyond the Garage's control.",
      "The Garage cannot guarantee that repairing one fault will resolve unrelated or underlying vehicle problems.",
    ],
  },
  {
    id: "parts-and-materials",
    title: "Parts and Materials",
    items: [
      "Replacement parts may be new, manufacturer-approved, aftermarket or reconditioned, as agreed with the Customer.",
      "Any specific requirements regarding replacement parts must be agreed before work begins.",
      "Removed parts will be disposed of unless the Customer requests their return in advance.",
    ],
  },
  {
    id: "payments",
    title: "Payments",
    items: [
      "Payment is due in full upon completion of the agreed work and before the vehicle is released.",
      "Accepted payment methods: [Cash / Debit Card / Credit Card / Bank Transfer].",
      "Any deposits or advance payments will be agreed before work commences.",
      "The Garage reserves the right to charge reasonable additional costs where these have been authorised by the Customer.",
      "Invoices must be settled by the agreed payment date.",
    ],
  },
  {
    id: "mot-testing",
    title: "MOT Testing",
    items: [
      "MOT tests will be carried out in accordance with applicable DVSA regulations.",
      "An MOT pass does not guarantee that a vehicle will remain roadworthy or free from faults.",
      "Any repairs required following an MOT failure will be quoted separately.",
      "No repairs will be carried out without the Customer's authorisation.",
    ],
  },
  {
    id: "warranty",
    title: "Warranty on Repairs, Servicing and Parts",
    items: [
      "All vehicle servicing carried out by the Garage is covered by a warranty of 12,000 miles or 12 months, whichever occurs first, from the date the service is completed.",
      "This warranty also applies to replacement parts supplied and fitted by the Garage, where applicable, subject to the relevant manufacturer's warranty and terms.",
      "Warranty cover applies to defects arising from the workmanship or parts supplied and fitted as part of the service or repair.",
      "Warranty does not cover normal wear and tear, accidental damage, misuse, neglect, lack of maintenance, or faults unrelated to the work carried out.",
      "Any warranty claim must be reported to the Garage as soon as reasonably possible.",
      "Customers must give the Garage a reasonable opportunity to inspect and rectify any issue covered by the warranty.",
      "Warranty work must be authorised by the Garage before any third-party repairs are carried out. Unauthorised repairs may affect warranty cover.",
      "Proof of service or repair and the original invoice may be required when making a warranty claim.",
      "This warranty is in addition to, and does not affect, the Customer's statutory rights under UK consumer law.",
    ],
  },
  {
    id: "customer-responsibilities",
    title: "Customer Responsibilities",
    items: [
      "Customers must remove personal belongings and valuables from their vehicles before handing them over.",
      "Customers must disclose any known security issues, vehicle defects or relevant mechanical problems.",
      "Customers must ensure they have adequate insurance where applicable.",
      "Customers must provide correct keys, locking wheel nut keys and security codes where required.",
    ],
  },
  {
    id: "vehicle-storage-and-collection",
    title: "Vehicle Storage and Collection",
    items: [
      "Customers must collect their vehicles promptly once notified that work is complete.",
      "Any storage charges must be communicated and agreed in advance.",
      "The Garage will take reasonable care of vehicles while they are in its possession.",
      "The Garage may take appropriate steps to recover unpaid invoices in accordance with applicable law.",
    ],
  },
  {
    id: "test-drives",
    title: "Test Drives",
    items: [
      "The Customer authorises the Garage's employees or authorised representatives to drive the vehicle where reasonably necessary for diagnostics, repairs, testing or quality checks.",
      "All test drives will be undertaken by appropriately authorised drivers.",
    ],
  },
  {
    id: "liability",
    title: "Liability",
    items: [
      "The Garage will exercise reasonable care when handling and working on vehicles.",
      "Nothing in these Terms and Conditions excludes or limits liability where doing so would be unlawful.",
      "The Garage is not responsible for pre-existing faults or damage unrelated to the work undertaken.",
      "The Garage will not be liable for loss of personal belongings left inside vehicles where the loss is not caused by its negligence or breach of duty.",
    ],
  },
  {
    id: "complaints-and-disputes",
    title: "Complaints and Disputes",
    items: [
      "Any concerns or complaints should be raised with the Garage as soon as possible.",
      "The Garage will investigate complaints fairly and aim to resolve matters promptly.",
      "Customers may exercise any rights available to them under applicable consumer protection legislation.",
    ],
  },
  {
    id: "data-protection",
    title: "Data Protection",
    items: [
      "Customer personal information will be handled in accordance with applicable UK data protection legislation.",
      "Information will only be used for legitimate business purposes, including bookings, communication, invoicing and service records.",
      "Customer information will not be sold to third parties.",
    ],
  },
  {
    id: "governing-law",
    title: "Governing Law",
    paragraphs: [
      "These Terms and Conditions are governed by the laws of England and Wales.",
      "Nothing in these Terms and Conditions affects the Customer's statutory rights under the Consumer Rights Act 2015 or other applicable UK legislation.",
    ],
  },
];

export default function TermsAndConditionsPage() {
  return (
    <>
      <Navbar {...contactPageData.navbar} activeHref="/terms-and-conditions" />
      <main id="main-content" className={styles.page}>
        <header className={styles.hero}>
          <div className={styles.container}>
            <nav className={styles.breadcrumb} aria-label="Breadcrumb">
              <Link href="/">Home</Link><span aria-hidden="true">/</span><span aria-current="page">Terms and Conditions</span>
            </nav>
            <p className={styles.eyebrow}>Customer information</p>
            <h1>Terms and Conditions</h1>
            <div className={styles.meta}>
              <span>A2z MOT Testing LTD</span>
              <span>Effective Date: <time dateTime="2019-03-06">6 March 2019</time></span>
            </div>
          </div>
        </header>
        <div className={`${styles.container} ${styles.layout}`}>
          <aside className={styles.sidebar}>
            <nav className={styles.contents} aria-label="Terms and conditions sections">
              <h2>On this page</h2>
              <ol>{sections.map(section => <li key={section.id}><a href={`#${section.id}`}>{section.title}</a></li>)}</ol>
            </nav>
          </aside>
          <article className={styles.document} aria-label="Terms and conditions for garage services">
            <div className={styles.introduction}>
              <p>These Terms and Conditions apply to all vehicle repairs, servicing, maintenance, inspections, diagnostics and other services provided by A2z MOT Testing LTD (&quot;the Garage&quot;) to its customers.</p>
              <p>By booking a vehicle in or authorising work, the Customer agrees to the following terms and conditions.</p>
            </div>
            {sections.map((section, index) => (
              <section key={section.id} id={section.id} className={styles.section} aria-labelledby={`${section.id}-title`}>
                <h2 id={`${section.id}-title`}>{index + 1}. {section.title}</h2>
                {section.items && <ul>{section.items.map(item => <li key={item}>{item}</li>)}</ul>}
                {section.paragraphs?.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
              </section>
            ))}
            <div className={styles.contact}>
              <p>Have a question about these terms?</p>
              <Link href="/contact-us">Contact our team <span aria-hidden="true">→</span></Link>
            </div>
          </article>
        </div>
      </main>
      <Footer {...contactPageData.footer} />
    </>
  );
}
