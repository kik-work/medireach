# MediReach - Final Update

MediReach is a web platform that helps people in Bangladesh find medicine, get it prescribed and order it safely. It connects patients, doctors, pharmacies and an admin team in one system.

It is an academic prototype. [Section 5](#5-what-is-real-and-what-is-simulated) lists what is simulated.

**Contents:** [1. Pitch](#1-the-pitch-in-30-seconds) · [2. System at a glance](#2-the-system-at-a-glance) · [3. Workflows by role](#3-workflows-by-role) · [4. Functional workflows](#4-functional-workflows) · [5. Real and simulated](#5-what-is-real-and-what-is-simulated) · [6. Demo script](#6-five-minute-demo) · [7. Likely questions](#7-questions-you-may-get) · [8. Key facts](#8-key-facts)

---

## 1. The pitch in 30 seconds

> **The problem.** To find a rare medicine in Bangladesh, you walk from shop to shop, because no system shows which pharmacy has it. Paper prescriptions get lost or reused. Brand names hide what is inside: Napa and Ace are both paracetamol, so people can take a double dose without knowing.
>
> **Our answer.** MediReach puts the whole path in one place. Search for a medicine, see which pharmacy has it, consult a doctor, get a digital prescription, order and track it.
>
> **Why it is safe.** Prescription medicines stay locked until a valid prescription exists, and an AI caution layer warns about risky combinations before you pay. **The AI informs; the doctor decides.**

### The three safety locks

If the audience remembers one thing, make it this:

| Lock | Rule | Who opens it |
|---|---|---|
| **People** | Doctors and pharmacies cannot work on the platform until they are verified | Admin |
| **Medicines** | A new medicine stays hidden until its medical details are reviewed | Verified doctor |
| **Purchases** | A prescription-only (Rx) medicine cannot be ordered without a valid prescription | The doctor who prescribes it, or the admin who approves an uploaded copy |

---

## 2. The system at a glance

```mermaid
flowchart LR
    Admin([Admin]) -->|verifies| Doctor([Doctor])
    Admin -->|verifies| Pharmacist([Pharmacist])
    Admin -->|adds medicines| DB[(Medicine database)]
    Pharmacist -->|proposes medicines| DB
    Doctor -->|reviews medicines| DB
    DB -->|facts| AI{{AI caution layer}}
    AI -->|warnings| Patient([Patient])
    Patient -->|books a visit| Doctor
    Doctor -->|prescribes| Patient
    Patient -->|orders and pays| Pharmacist
    Pharmacist -->|packs and delivers| Patient
```

| Role | Main job | Needs approval? | Starts at |
|---|---|---|---|
| **Visitor** | Searches medicines and compares pharmacies, with no account | No | `/` |
| **Patient** | Consults doctors, orders medicine, sets up refills | No, active at once | `/patient` |
| **Doctor** | Consults, prescribes, reviews new medicines | Yes, by the admin | `/doctor` |
| **Pharmacist** | Manages stock, fulfils orders and refills | Yes, by the admin | `/pharmacist` |
| **Admin** | Verifies people and prescriptions, manages the catalogue | Built-in account | `/admin` |

---

## 3. Workflows by role

### 3.1 Visitor: using the website without an account

1. **Search** by brand (Napa), generic name (paracetamol) or condition (fever). Filter by category, Rx-only or rare.
2. **Locate.** Each medicine page lists the verified pharmacies that have it, with price and quantity. **Near me** shows pharmacies within 10 km first; otherwise pick a city. The rest of the country is listed below.
3. **Read the cautions** from the AI panel: uses, warnings, side effects and other brands with the same ingredient.
4. **Fill a cart.** This works without an account. Checkout asks the visitor to log in as a patient.

### 3.2 Patient dashboard

The home page, **Your care**, shows four lines: next visit, orders, refills and prescriptions. Each one links to what the patient should do next.

| Menu | What the patient does there |
|---|---|
| **Find a doctor** | Describes a problem in their own words, or types a doctor's name. Books a video or chat slot in the next 14 days |
| **My appointments** | Chats, joins the call, uploads test reports, follows the visit step by step |
| **My prescriptions** | Sees the doctor's prescriptions, or uploads a photo or PDF of a paper one. **Order** puts the medicines in the cart |
| **Refills** | Sets up repeat orders for long-term medicines |
| **Cart** | Gets the AI safety check, then pays and places the order |
| **My orders** | Pays, tracks each step, cancels an unpaid order |

**Typical journey:** find a doctor → consult → get a prescription → order → pay → track → refill.

### 3.3 Doctor dashboard

A new doctor can log in, but cannot take bookings, prescribe or review medicines until the admin verifies them.

1. **Set up a practice profile:** specialty, fee and conditions treated. Switch to **On leave** when unavailable.
2. **Answer requests:** approve, move to another time, or decline.
3. **Consult** by chat or video.
4. **Assign tests** and check the reports the patient uploads.
5. **Prescribe.** The prescription is linked to the patient and valid for 30 days.
6. **Review new medicines.** The doctor writes the medical details the AI will use ([4.2](#42-adding-a-medicine)).

### 3.4 Pharmacist dashboard

The pharmacist signs up together with their pharmacy, and the admin approves both in one step. While waiting, they can prepare their stock.

| Menu | What the pharmacist does there |
|---|---|
| **Dashboard** | Sees new orders, low stock (under 10 units), and revenue from delivered orders |
| **Orders** | Checks the prescription on Rx items, then moves each paid order: Confirm → Pack → Deliver |
| **Refill orders** | Accepts or declines automatic refill requests, and fulfils refill orders |
| **Inventory** | Sets quantity and price, lists a medicine from the catalogue, or proposes a missing one |
| **My pharmacy** | Updates the address, phone and map position used by **Near me** |

### 3.5 Admin dashboard

The home page shows a **Needs attention** list, so the admin sees at once what is waiting.

| Menu | What the admin does there |
|---|---|
| **Doctors** | Checks the BMDC number, then approves or rejects |
| **Pharmacies** | Checks the DGDA licence and the pharmacist's registration, then approves or rejects |
| **Uploaded prescriptions** | Compares the file with the medicines listed. Approves, or rejects with a reason. Can suspend an approval later |
| **Patient accounts** | Suspends or reinstates accounts |
| **Medicine database** | Adds, edits and deletes medicines. **The admin cannot publish one alone:** a doctor must approve it |
| **Orders** | Sees all orders. Moves them forward or cancels them |

**Privacy point worth saying out loud:** the admin cannot see consultations. Chats and test reports stay between the patient and their doctor.

---

## 4. Functional workflows

### 4.1 Verification: who checks what

| What is checked | Checked by | Checked against | Until then |
|---|---|---|---|
| Doctor | Admin | BMDC number | Cannot take bookings or prescribe |
| Pharmacy and pharmacist | Admin | DGDA licence, Pharmacy Council number | Hidden from search, receives no orders |
| Uploaded prescription | Admin | The photo or PDF | Its Rx medicines stay locked |
| New medicine | Verified doctor | Their medical knowledge | Hidden from patients and from the AI |
| Automatic refill | Pharmacist | Whether they can supply it | No automatic orders are placed |

The admin can suspend a doctor, pharmacy or patient at any time. A suspended user cannot log in.

### 4.2 Adding a medicine

```mermaid
flowchart LR
    A[Admin adds a medicine] --> W[Waiting for review]
    P[Pharmacist proposes one] --> W
    W --> D{Verified doctor reviews}
    D -->|approves and adds medical details| L[Live in the catalogue]
    D -->|rejects with a reason| R[Rejected]
    R -->|fixed and sent again| W
    L -->|key details changed| W
```

1. The admin or pharmacist enters the **basic details**: brand, generic name, strength, price, Rx or not.
2. A verified doctor adds the **medical details**: uses, cautions, side effects and interactions.
3. Once approved, the medicine goes live. One proposed by a pharmacist also joins that pharmacy's inventory.
4. If the admin later changes the generic name, ingredients, strength, form or Rx status, it comes off sale until a doctor approves it again.

### 4.3 How the AI uses the database

The AI **looks facts up**; it does not invent them. It is not trained on patient data. Its knowledge grows each time a doctor approves a medicine, because the doctor's notes go straight into the database it reads.

**AI caution layer** (medicine pages and cart):

1. **Collect.** It takes the medicines on screen. For a logged-in patient, it adds those from their valid prescriptions, active refills and last 30 days of orders.
2. **Compare.** It checks every pair for the same ingredient (Napa + Ace) and for known interactions (Warf + Ecosprin).
3. **Warn.** It shows each risk as minor, moderate or major.
4. **Explain (optional).** Claude can reword those same facts in plain language. If it is off or fails, the warnings still appear in full.

It warns but does not block the order. Only a missing prescription blocks checkout.

**AI doctor finder:** matches the patient's words to one of 11 specialties and lists the verified doctors. Words such as "chest pain" trigger an emergency notice to call 999. It suggests a kind of doctor and never gives a diagnosis.

### 4.4 Appointment lifecycle

```mermaid
flowchart LR
    R[Requested] -->|doctor approves| A[Approved]
    R -->|doctor moves the time| S[Rescheduled]
    R -->|doctor declines| X[Declined]
    A --> V[Video or chat]
    S --> V
    V --> T[Test reports, if needed]
    T --> RX[Digital prescription]
    RX --> O[Medicine order]
```

- A booked slot is locked, so two patients cannot take the same time.
- Chat and video open only after the doctor approves or reschedules.
- The patient can cancel until the visit is completed. If the doctor declines, the patient is shown other doctors in that specialty.
- **Test reports** have their own cycle: doctor assigns → patient uploads → doctor reviews → checked, or asked to upload again.

### 4.5 Prescription lifecycle

There are two ways to unlock an Rx medicine:

| Route | Steps | Unlocks when |
|---|---|---|
| **From a MediReach doctor** | Doctor writes it, usually during a visit | At once |
| **Paper prescription** | Patient uploads a photo or PDF → admin checks it | The admin approves it |

Both last 30 days from the issue date. The doctor can edit or delete their own, and the admin can suspend an uploaded one. Either way, the medicines lock again.

### 4.6 Order lifecycle

```mermaid
flowchart LR
    C[Cart] --> Q{Rx medicine without a valid prescription?}
    Q -->|yes| B[Checkout blocked]
    Q -->|no| K{Enough stock?}
    K -->|yes| P[Placed]
    K -->|no| PO[Pre-order]
    P --> Y[Paid]
    PO --> Y
    Y --> F[Confirmed]
    F --> G[Packed]
    G --> H[Delivered]
```

- **One order per pharmacy.** A cart with two pharmacies becomes two orders.
- **Pay first.** The patient pays by bKash or card at checkout, or later from My orders. The pharmacy cannot start until the order is paid.
- **Stock** is reserved when the order is placed and returned if it is cancelled. A pre-order waits for new stock.
- **Cancelling.** The patient can cancel an unpaid order the pharmacy has not confirmed. The pharmacist or admin can cancel any time before delivery, and a paid order is then refunded.

### 4.7 Refill lifecycle

```mermaid
flowchart LR
    S[Patient sets up a refill] --> Q{Auto-order on?}
    Q -->|no| M[Reminder, patient presses Order now]
    Q -->|yes| W[Request goes to the pharmacy]
    W -->|accepts| G[Order placed on each due date]
    W -->|declines| M
    M --> P[Patient pays]
    G --> P
    P --> F[Pharmacy confirms, packs, delivers]
```

- The patient chooses the medicine, pharmacy, number of packs and how often, for example every 30 days.
- The dashboard reminds them a week ahead.
- Rx refills need a valid prescription **every time**. If it has expired, the automatic order fails, the patient sees why, and the system tries again the next day.
- The patient can pause or unsubscribe, and the pharmacy can stop an accepted refill.

---

## 5. What is real and what is simulated

Say this before someone asks. It builds trust.

| Works in the prototype | Simulated or not built yet |
|---|---|
| Accounts and the four dashboards | **Licence checks:** the admin checks by hand, with no link to the BMDC or DGDA registers |
| Medicine search, stock and Near me | **Payment:** no money moves, and the doctor's fee is not collected |
| Prescription lock, uploads and admin review | **Video call:** demo screen only, no real audio or video. Chat is real |
| Orders, refills and test reports | **Delivery:** a status only, no courier |
| AI warnings and doctor finder | **Catalogue:** a small sample set, not the full DGDA list |

---

## 6. Five-minute demo

**One medicine, four roles.** A patient needs Warf, a rare Rx blood thinner.

**Before you start:** one browser holds one login, so open a separate browser or browser profile for each role. The steps assume the original sample data.

| Role | Login | Password |
|---|---|---|
| Patient | `patient@medireach.com` | `patient123` |
| Doctor | `doctor@medireach.com` | `doctor123` |
| Pharmacist | `pharmacist@medireach.com` | `pharmacist123` |
| Admin (at `/admin`) | `admin@medireach.com` | `admin123` |

| # | Window | Do | Say |
|---|---|---|---|
| 1 | Patient, logged out | Medicines → tick **Rare only** → open **Warf** | "Two pharmacies in our sample network have this. You found both in ten seconds." |
| 2 | Same | Add Warf from Gulshan Specialty Pharma. Add **Ecosprin** too. Open the cart | "The AI caught a major interaction: both raise bleeding risk." Remove Ecosprin |
| 3 | Same | Log in as the patient and return to the cart | "Still locked. No prescription, no order." |
| 4 | Patient | Find a doctor → type **chest pain** | "It spots an emergency and says call 999." |
| 5 | Patient | Clear, type **Farhana**, book Farhana Akter at any free time | "The patient picks a free slot." |
| 6 | Doctor | Approve → open the visit → **Prescription** → prescribe Warf | "Now a licensed doctor has decided." |
| 7 | Patient | Reload the cart → pay by bKash, `01712345678` | "The same medicine is now unlocked." |
| 8 | Pharmacist | Orders → **Confirm** → **Mark packed** → **Mark delivered** | "The pharmacy sees a verified prescription and a paid order." |
| 9 | Admin | Pharmacies → approve **New Horizon Pharmacy** | "One click verifies the pharmacy and its pharmacist." |
| 10 | Doctor | Medicine reviews → **Fexo** → add a description, one use and one caution → approve | "A doctor, not the admin, decides when a medicine goes live." |

Short on time? Do steps 1 to 3 and 5 to 8.

---

## 7. Questions you may get

**Did you train an AI model?**
No, on purpose. A trained model can invent a dose. Ours retrieves facts that doctors approved, so every warning can be traced to its source.

**Does the AI diagnose or prescribe?**
No. It explains risks and suggests a kind of doctor. A licensed doctor makes every treatment decision.

**What if the AI misses something?**
It can. It only knows the interactions recorded in the database, so "none found" means none recorded. That is why the doctor stays in charge.

**Can someone get around the prescription lock?**
Not at checkout. The server checks every order, including refills, not just the screen.

**Can a prescription be used twice?**
Today, yes, within its 30 days. Marking prescriptions as used is on our roadmap.

**How do you know a doctor is real?**
The admin checks the BMDC number by hand. A live version would connect to the official register.

**Can this launch tomorrow?**
No. It needs DGDA approval and licensed partners first. The requirements are in [docs/REGULATORY-SAFETY.md](docs/REGULATORY-SAFETY.md).

**What comes next?**
Official licence registers, a real payment gateway and courier, single-use digital prescriptions, the full DGDA medicine list, and a Bangla version.

---

## 8. Key facts

| | |
|---|---|
| **Built with** | Next.js 16, React 19, TypeScript, Tailwind CSS |
| **Data** | MongoDB, or a local file when no database is set |
| **AI wording** | Claude API (optional) |
| **Security** | Hashed passwords, signed sessions, role checks on the server |
| **Testing** | 124 automated tests, all passing on 10 December 2026 |
| **Sample data** | 18 medicines (15 live, 4 of them rare), 7 verified pharmacies in 5 cities, 24 verified doctors in 11 specialties |
