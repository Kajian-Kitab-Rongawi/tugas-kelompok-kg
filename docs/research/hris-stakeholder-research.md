# HRIS/HR Technology Stakeholder Research Brief

Status: **Draft for review — 2026-12-22.** Research-only deliverable. It does not change architecture, code, the ontology, or specs, and it does not alter CQ1–CQ5. Any subsequent change requires user approval and spec-before-code.

Question: *What do stakeholders actually want from HRIS/HR technology in the real world, and what does that imply for this project's current business and system architecture?*

---

## 1. Executive summary

1. **Real-world HRIS value is operational before it is analytical.** Buyers and users expect a reliable system of record for worker data, data quality and integration, employee and manager self-service, compliance/auditability, privacy and security, and actionable reporting. Analytics sophistication, AI, and graph-style relationship discovery are secondary for most organisations. (SHRM 2023, 2026; CIPD 2023; ISG 2023; Sapient 2022–23; ScottMadden/APQC 2024)

2. **Demand is real but delivery is uneven.** Independent and practitioner evidence shows low analytics maturity (77% of people-analytics-using organisations at reporting levels 1–2; only 29% rate data quality high), weak manager/employee self-service adoption, and substantial buyer dissatisfaction (30% regret a recent HR tech purchase; only 29% would recommend their primary platform; roughly three-quarters of functionality used; 62% active employee use). Some of these figures come from a conference presentation reported by SHRM and are directional rather than audited benchmarks. (SHRM 2023; SHRM 2026; ISG 2023; CIPD 2023)

3. **Managers are a critical adoption bottleneck.** Managers experience HRIS as role intrusion and administrative burden unless role clarity, interpersonal trust, leadership support, and daily usability are addressed. This is the strongest qualitative finding in the recent manager-focused literature. (Sofi, Al-Fattal & Fan 2025; Tursunbayeva et al. 2017; ISG 2023)

4. **Privacy, data protection, and compliance are design constraints, not add-on features.** Data minimisation, storage limitation, access control, retention, transparency, works-council co-determination, high-risk AI rules, bias audits, and pay/workforce reporting obligations shape what can be collected, kept, shown, and automated. (ICO; Article 29 WP 2017; EU AI Act; NYC LL144; EU Pay Transparency Directive 2023/970; SEC 2020; ISO 30414:2025; CSRD/ESRS S1)

5. **Skills, succession, and internal mobility are genuine stakeholder priorities, but the evidence favors structured talent development over black-box ranking.** Organisations report succession-planning gaps and increasing internal development; however, skills/succession tools require validated competency data, fairness, employee trust, and human review. (SHRM Data Watch 2024; SHRM Talent Trends 2024; SHRM State of the Workplace 2023–24; CIPD 2024; Deloitte 2022; ESCO; O*NET)

6. **Category confusion is widespread and material.** HRIS, HRMS, HCM, payroll, ATS, LMS, performance/engagement, people analytics, and skills/org-design tools overlap commercially but differ in job-to-be-done and system-of-record status. TK-KG is **not** an HRIS, HRMS, or HCM. It is a research/teaching knowledge-graph and query prototype over public-figure Wikidata skill and employment snapshots plus synthetic reporting, project, and skill layers. (SHRM 2026; `SPEC-data-pipeline.md`; `SPEC-web-app.md`; `docs/ontology.md`)

7. **The business-level flaws hypothesis is largely confirmed, with qualifications.** The main risks are not the ontology or the SPARQL query logic. They are:
   - missing operational HRIS substrate (core employee records, workflows, self-service, compliance, security);
   - synthetic reporting/project/skill relationships presented alongside real named people, which creates a provenance and misinterpretation risk;
   - Wikidata's notability, social, and error biases;
   - no authentication or access control and no real HR-data governance;
   - a narrow CQ-shaped scope that only partially overlaps dominant real-world HRIS demand.

8. **CQ1–CQ5 can remain untouched.** CQ1 (reporting line), CQ3 (relation path), and CQ5 (succession candidates) map to plausible stakeholder questions; CQ2 (tenure/role history) and CQ4 (employment overlap) are analytically interesting but weaker differentiators and more privacy-sensitive. The recommendation is to position the project honestly as a bounded research/teaching prototype, and—only if the team wants stakeholder-facing relevance—approve a separate spec for privacy-safe, explainable decision support rather than pretending to be a complete HRIS.

---

## 2. Scope, method, and source hierarchy

### 2.1 Scope

Included: HRIS/HR technology stakeholder needs, jobs-to-be-done, pain points, decision criteria, adoption barriers, workflows, data governance/privacy constraints, compliance obligations, and success measures; category definitions; the fit between TK-KG and real-world expectations; options that preserve CQ1–CQ5.

Excluded: architecture or code changes; spec changes; ontology changes; primary data collection from live stakeholders; legal advice.

### 2.2 Method

- Targeted search of primary research, regulatory/standards sources, public procurement documents, and practitioner evidence (Dec 2026).
- Preference for sources with transparent methodology/sample sizes; academic and regulatory sources over vendor/analyst material.
- PDFs downloaded and text-extracted where web fetch could not render them; key figures and quotations checked against source text or search-indexed primary text.
- Material claims triangulated across at least two independent source types where possible.
- Each source recorded with date, geography, segment, method/sample, claim type, and caveats.
- Draft claims subjected to an adversarial self-review (Section 10).

**Claim-type labels used in the evidence table**

- **E**: empirical evidence from a survey, academic study, administrative/regulatory source, or standard.
- **I**: interpretation or synthesis by a credible practitioner/analyst organisation, or by this brief.
- **O**: opinion, conference reporting, or vendor/consultancy marketing-adjacent material.

**Source classes**

- **R**: regulation, regulator guidance, or official standard.
- **A**: peer-reviewed academic research or systematic review.
- **S**: independent/professional-body or multi-client survey with visible method.
- **C**: consultancy/analyst/vendor survey or commentary (use with caution).
- **P**: first-party practitioner account or public procurement document.

### 2.3 Limitations

- Evidence is skewed to the US, UK, and EU. There is limited coverage of low- and middle-income countries and of non-English-speaking East Asia; one Japan survey and one Wikidata workshop paper are included.
- Several significant surveys are by consultancies, vendors, or professional bodies with commercial interests. They are labelled and not used alone for material claims.
- Full texts were paywalled for some academic articles and for ISO 30414:2025; some regulator pages blocked automated fetching and were verified through search-indexed primary text. Details are in the Verification Log.
- No new interviews were conducted with TK-KG stakeholders; the interview guide in Section 9 is proposed, not completed.
- "Real world" is not a single market: needs differ by organisation size, sector, jurisdiction, unionisation, and HR operating model. The brief flags where evidence is segment-specific.

---

## 3. What the categories mean and where TK-KG sits

SHRM's 2026 explainer defines **HRIS** as the core system for employee records, **HRMS** as a broader suite adding functions such as time/attendance, benefits, and payroll, and **HCM** as an end-to-end lifecycle suite from recruiting through succession. It also lists adjacent categories: ATS, payroll, LMS, performance management, engagement, and workforce analytics. SHRM describes HRIS as a "single source of truth" and treats employee and manager self-service as core value. (SHRM, 2026-07-09)

| Category | Core job-to-be-done | Typical buyer/user expectation | TK-KG fit |
|---|---|---|---|
| **HRIS** | System of record for worker and employment data | Reliable master data, org structure, self-service updates, security, reporting, compliance | **No.** Lacks editable records, workflows, access control, retention, audit trail, real HR data |
| **HRMS** | HRIS plus time, attendance, benefits, payroll-adjacent administration | Integrated administration, rules, employee/manager transactions | **No.** No transactional modules |
| **HCM** | End-to-end talent lifecycle: recruit → onboard → develop → perform → reward → offboard/succession | Suite integration, talent processes, analytics, mobile/self-service | **No.** Narrow analytical prototype only |
| **Payroll** | Accurate, compliant pay and deductions | Statutory rules, auditability, security, integrations | **No.** |
| **ATS** | Vacancy, candidate pipeline, screening, offers | Candidate experience, workflow, compliance/non-discrimination, integration | **No.** No candidate workflow; PEV evidence on AI screening applies to adjacent risk |
| **LMS / L&D** | Learning delivery, skills development, compliance training | Content, tracking, skills gap analysis, manager visibility | **No.** Skill nodes are minimal and synthetic; no learning workflow |
| **Performance / engagement** | Goals, reviews, feedback, surveys | Manager/employee workflows, fairness, privacy, analytics | **No.** No performance or engagement data |
| **People analytics** | Answer workforce questions from integrated HR data | Data quality, governance, skills, explainability, decision support | **Partial.** Graph/SPARQL can model relationships; lacks production data quality, governance, validation, and decision context |
| **Skills / org-design tools** | Skills taxonomies, role architecture, internal mobility | Validated skills data, interoperability, fairness, manager/HR adoption | **Very partial.** Uses a tiny synthetic skill set linked to Wikidata; no taxonomy import from ESCO/O*NET |
| **Knowledge-graph research prototype** | Explore relational queries over linked data | Transparent provenance, reproducibility, clear limits, research/teaching value | **Best current fit.** Public-figure snapshot + synthetic layer, read-only local demo |

**Implication:** TK-KG currently sits closer to a **research/teaching knowledge-graph prototype for relational workforce questions** than to any commercial HR technology category. Its RDF/SPARQL, SHACL validation, saved queries, and web UI are legitimate research capabilities. They are not a substitute for an HRIS and should not be marketed as one.

---

## 4. Stakeholder needs, jobs-to-be-done, and evidence

### 4.1 Stakeholder map

| Stakeholder | Main job-to-be-done | Top pains / barriers | Decision criteria / success measures | Strongest evidence |
|---|---|---|---|---|
| **HR leaders / CHROs** | Reliable workforce visibility, board-ready reporting, talent risk management | Data quality, fragmented systems, reporting that does not inform decisions, cost/ROI uncertainty | Data quality, adoption, compliance, cost per employee, strategic impact | SHRM 2023; CIPD 2023; SHRM 2026; SHRM State of the Workplace 2023–24 |
| **HR operations / shared services** | Efficient, accurate transactions and employee support | Cost pressure, manual work, case volume, poor self-service, integration | Cost per employee, FTE ratios, accuracy, cycle time, service quality, portal/self-service adoption | ScottMadden/APQC 2024; ISG 2023; Sapient 2022–23 |
| **Line managers** | Manage people admin and decisions quickly without extra burden | Role intrusion, ambiguous expectations, poor usability, lack of training/trust | Time saved, clarity, trust, perceived usefulness, support | Sofi et al. 2025; Tursunbayeva et al. 2017; ISG 2023 |
| **Employees** | Update data, find policies, see pay/benefits, learn, grow career | Poor UX, distrust, privacy concerns, low awareness, inconsistency | Ease of use, accuracy, trust, self-service adoption, perceived fairness | Sapient 2022–23; SHRM 2026; SHRM 2023; Pew 2023; ICO |
| **Recruiters / talent acquisition** | Fill roles quickly and fairly with good candidates | Volume, skills shortages, screening accuracy, candidate no-shows/early attrition, AI distrust | Time-to-fill, quality of hire, candidate experience, compliance/bias audit | CIPD 2024; SHRM 2024; Pew 2023; Horodyski 2023 |
| **L&D / skills teams** | Close skills gaps, support internal mobility and succession | Skills data quality, fragmented learning/HR systems, time and budget | Skill coverage, internal fill rate, learning impact, career progression | CIPD Learning at Work 2023; SHRM Talent Trends 2024; Deloitte 2022; ESCO/O*NET |
| **Compensation / benefits** | Pay equity, transparency compliance, competitive rewards | Pay transparency pressure, manager/employee questions, data comparison, regulatory variation | Pay-gap metrics, compliance, internal equity, competitiveness, communication | WTW 2024 Pay Transparency Survey; EU Pay Transparency Directive 2023/970; SHRM 2023 |
| **Compliance / data protection / works councils** | Lawful, fair, transparent processing; employee consultation | Rights requests, retention, monitoring/co-determination, high-risk AI, bias audits | GDPR/UK GDPR compliance, DPIA, audit logs, contract terms, consultation outcomes | ICO; Article 29 WP 2017; BetrVG §87(1)(6); EU AI Act; NYC LL144; public procurement |
| **IT / data engineers / analytics** | Integrate data, secure systems, enable analysis | Metadata fragmentation, quality, access management, schema/standards drift | Interoperability, security, data freshness, lineage, quality, total cost | SHRM 2023; HR Open Standards 4.5/4.6; ESCO/O*NET; SHRM 2026 |
| **Executives / board** | Understand workforce risks, succession, costs, human capital | Lack of quantified/forward-looking people data; over-reliance on narrative | Decision relevance, materiality, comparability, trust | CIPD 2023; SEC 2020; ISO 30414:2025; SHRM Data Watch 2024 |
| **Candidates** | Find a suitable role, be treated fairly, understand pay | Opaque screening, AI decisions, salary uncertainty, delays | Transparency, fairness, response speed, pay range, human review | Pew 2023; Horodyski 2023; WTW 2024; CIPD 2024 |
| **Alumni / former employees** | Leave well, maintain network, return or refer | Poor exit experience, little contact, rehire process friction | Exit experience, alumni engagement, rehire/boomerang rates | Gallup 2024; Recruit 2023; ICO retention guidance |
| **External auditors / regulators / investors** | Verify disclosures, controls, and compliance | Inconsistent metrics, missing evidence, weak data lineage | Audit trail, comparable metrics, materiality, controls | SEC 2020; ISO 30414:2025; CSRD/ESRS S1; ICO |

### 4.2 HR leaders / CHROs and the HR function

**What they want.** Reliable workforce information, better decision support, talent risk visibility (especially succession), and technology that employees and managers actually use. Technology is judged increasingly by outcomes and adoption, not feature count.

**Evidence**

- SHRM's 2023 people-analytics study (n=2,149 HR professionals; n=182 HR executives; organisations using people analytics; unusually, the sample excludes non-users) found 71% of HR executives said people analytics is essential to HR strategy, but only 57% reported that it demonstrates profits/savings. Only 30% of organisations had a dedicated people-analytics function. Data quality was weak: only 29% rated it high/very high; insufficient resources included upskilling HR data literacy (58%), data infrastructure (56%), and data tools (48%). 95% said it is important to understand the rationale behind AI algorithms; 88% would not trust recommendations without that understanding. (SHRM 2023)
- SHRM's 2026 conference-reported survey of >6,000 HR professionals found 30% regretted their most recent HR tech purchase, only 29% would recommend their primary platform to a similar-sized organisation, and ease of use/UX was the strongest satisfaction predictor. (SHRM 2026, conference reporting; directional)
- CIPD's UK survey (n=1,560; HR and senior decision-makers) found only 12% said people matters are discussed at every board meeting; 54% were satisfied with people information but only 40% were positive about the quality of people data. HR leaders were less positive than non-HR leaders (51% vs 58% on information). (CIPD 2023)
- SHRM's State of the Workplace 2023–24 (n=2,028 HR professionals) reported 49% named succession planning a top priority, yet only 21% said their organisation was effective at upskilling/reskilling in 2023. (SHRM 2024)

**Success measures.** Data quality, board use of people data, adoption, time-to-decision, talent coverage/succession readiness, cost, compliance. Measurement of business value is itself a gap: ISG found the proportion of HR tech leaders able to measure business value fell to 46% in 2023 from 64% in 2021. (ISG 2023; C)

### 4.3 HR operations and shared services

**What they want.** Lower cost to serve, fewer errors, fewer manual transactions, higher self-service adoption, and integrated systems.

**Evidence**

- ScottMadden/APQC's 2023 HR Shared Services benchmark (8th cycle; 52 metrics, 31 qualitative questions; 80% North American centres; participant count not disclosed) found top-quartile organisations had total HR function cost of $489 per employee versus $600 median and $846 bottom quartile (42% lower than bottom quartile). 94% of participants had a portal. (ScottMadden/APQC 2024)
- Sapient's 25th HR Systems Survey (2,515 unique organisations; 37M workers; fieldwork 2022) reported employee self-service adoption at 74% and manager self-service at 65%, HR portals/communications at 54%, and HR content/document management at 53%. Payroll self-service was 87%. On average 65% of the workforce accessed the HRMS weekly. (Sapient 2023; analyst survey)
- ISG's 2023 survey of 150 large companies (5,000–50,000+ employees) reported mobile-enabled ESS/MSS as the top initiative (61%), but fewer than half used chatbots and about 28% used a knowledge base/portal. ISG's earlier 2021 study found fewer than 25% were "very successful" at employee self-service adoption and only 10% "very successful" at manager self-service; over 50% were not successful at either. (ISG 2023; C)

**Success measures.** Cost per employee, HR FTE ratio (ScottMadden median 1:149 in the report), transaction accuracy, case resolution, self-service adoption, business-value measurement. (ScottMadden/APQC 2024)

### 4.4 Line managers

**What they want.** Clear, low-friction tools for approvals, team data, performance, leave, and talent decisions; support with hard conversations; and recognition that HRIS admin is secondary to their day job.

**Evidence**

- Sofi et al.'s qualitative study (25 interviews across five large UK organisations in manufacturing, finance, public administration, and professional services) identified six themes: interpersonal trust, role identity, leadership influence, organisational culture, emotional resistance, and the gap between expected usefulness and daily utility. Managers experienced HRIS as role intrusion and unclear role expectations; many felt excluded from HRIS design, training, and research. (Sofi et al. 2025; A; qualitative, UK, 25 interviews)
- Tursunbayeva et al.'s systematic review of HRIS in health care found limited evaluative evidence but reported one study where line managers perceived HR roles negatively and supervisors' workload increased. (Tursunbayeva et al. 2017; A)
- ISG's survey makes manager self-service a top investment area but shows historically low perceived success, consistent with the qualitative evidence. (ISG 2023; C)
- SHRM's buyer research identifies ease of use/UX as the strongest predictor of satisfaction. (SHRM 2026; O)

**Success measures.** Manager adoption, time spent on HR admin, perceived role clarity, data accuracy, trust in recommendations. For TK-KG, CQ1/CQ3 are manager-relevant only if results are easy to interpret and do not become surveillance or performance-ranking tools.

### 4.5 Employees

**What they want.** Accurate personal data, easy self-service, transparency about how data is used, fair treatment, and control over sensitive information.

**Evidence**

- Sapient reports 74% employee self-service adoption and 65% weekly HRMS access, suggesting employees will use digital HR for core tasks where available. (Sapient 2023; C)
- SHRM's 2026 research reports only 62% of employees actively use implemented HR technology and respondents use about three-quarters of available functionality. (SHRM 2026; O)
- SHRM's 2023 people-analytics study found 95% said it is important to understand how AI reaches decisions, and 88% would not trust recommendations without an explanation. (SHRM 2023; S)
- US public opinion is sceptical of AI in hiring and monitoring: 66% would not want to apply where AI helps make hiring decisions; 71% oppose AI making a final hiring decision; 55% oppose AI analysis for firing. (Pew 2023; n=11,004; ±1.4pp)
- UK/EU data protection law gives employees information, access, rectification, erasure, and objection rights subject to lawful bases; employee consent is rarely valid. (ICO; Article 29 WP 2017)

**Success measures.** Self-service adoption, data accuracy, trust, complaint/requests volume, accessibility, privacy confidence. Accessibility is a legal expectation in many jurisdictions (e.g., WCAG-aligned public-sector rules), but it was not independently measured in the sources reviewed here.

### 4.6 Recruiters / talent acquisition and candidates

**What they want.** Recruiters want efficient sourcing, accurate screening, reduced no-shows and early attrition, and defensible fairness. Candidates want clarity, speed, pay transparency, human review, and fair treatment.

**Evidence**

- CIPD's 2024 resourcing survey (n=1,016 UK HR/people professionals; YouGov) found 83% of organisations attempting recruitment had difficulties; 41% of those selecting candidates saw new recruits resign within 12 weeks (always/mostly/sometimes); 27% experienced candidates failing to turn up on the first day; 78% increased recruitment technology use; 58% said technology helped screen out unsuitable candidates. (CIPD 2024; S)
- SHRM's 2024 Talent Trends (n=2,366 US HR professionals) found more than 3 in 4 organisations had difficulty recruiting full-time regular roles; 54% used pre-employment assessments; 1 in 4 positions in the last 12 months required new skills. (SHRM 2024; S)
- Pew (n=11,004 US adults) found 28% favour AI reviewing applications, 41% oppose, 30% unsure; 7% favour AI making final hiring decisions, 71% oppose; 66% would not want to apply to an employer using AI to help make hiring decisions. (Pew 2023; A/S)
- Horodyski's survey of 552 job seekers/users of AI recruitment tools (12 nationalities, 20+ industries, Prolific, Nov–Dec 2021) found generally positive perceptions on usefulness/ease of use, with concerns about nuance, accuracy, reliability, and immaturity. (Horodyski 2023; A; non-representative online sample)
- WTW's 2024 Pay Transparency Survey (n=1,674 globally; 527 North America; June 2024) found employers increasingly communicate pay ranges to external (75%) and internal (69%) candidates; regulatory requirements are a top driver. (WTW 2024; C)
- New York City Local Law 144 requires bias audits within one year before using automated employment decision tools, public summary information, and candidate/employee notices; effective 2023, enforcement from July 5, 2023. (NYC DCWP; R)
- The EU AI Act classifies AI systems for recruitment/selection and for decisions on promotion, termination, task allocation, and monitoring/performance as high-risk under Annex III(4). (EU AI Act; R)

**Success measures.** Time-to-fill, quality-of-hire, early attrition/no-shows, candidate conversion (Pew shows AI involvement can deter candidates), fairness/bias audit results, compliance notices.

### 4.7 L&D and skills teams

**What they want.** A credible view of current and needed skills, efficient learning delivery, career paths, internal mobility, and evidence that development closes gaps.

**Evidence**

- CIPD's Learning at Work 2023 survey (n=1,108 learning practitioners; 91% UK; Jan–Feb 2023) highlighted succession planning and developing future skills as top focus areas. (CIPD 2023; S)
- CIPD's 2024 resourcing survey found 56% developed more talent in-house than the previous year; 42% increased L&D opportunities for retention (up from 35% in 2022); 31% created clearer career paths (up from 24%). (CIPD 2024; S)
- Deloitte's 2022 skills-based organisation research (1,021 workers and 225 business/HR executives globally; consultancy survey) found strong directional preference for skills-based models, but fewer than one in five were adopting skills-based approaches to a significant extent. (Deloitte 2022; C/O)
- SHRM's 2024 Talent Trends found 1 in 4 positions required new skills, driven by growth and changing technology; only 4% of organisations using an internal talent marketplace said it used AI to match employees. (SHRM 2024; S)
- Mature external taxonomies exist: ESCO contains 2,942 occupations mapped to ISCO-08 and is available in 28 languages; O*NET provides detailed occupation/skill data; HR Open Standards includes competency and learning/employment record schemas. (ESCO; O*NET; HR Open Standards; R/S)

**Success measures.** Skills coverage, internal fill rate, learning completion/impact, career mobility, succession readiness. Evidence for hard ROI of skills graphs is thin; most claims are vendor or consultancy assertions.

### 4.8 Compensation and benefits

**What they want.** Pay equity analysis, compliance with transparency rules, competitive pay, and clear communication to managers and employees.

**Evidence**

- SHRM's 2023 people-analytics survey found compensation/benefits among the top uses of people analytics (58%). (SHRM 2023; S)
- WTW's 2024 survey found regulatory requirements are the most common driver of pay transparency (73% North America; 69% Europe). Most organisations already communicate job level (74%), how base pay is determined (65%), and variable pay opportunities (58%). Employers expect more questions from employees (72%) and managers (71%). (WTW 2024; C)
- The EU Pay Transparency Directive (EU) 2023/970 requires pay-gap reporting for employers with 100+ workers: annual reporting for 250+ workers from June 2027; every three years for 150–249 workers from June 2027 and for 100–149 workers from June 2031. (EU 2023/970)
- Indeed Hiring Lab analysis of US postings found 57.8% included salary information in September 2024 (up from 52.2% in 2023), with state laws driving increases. (Indeed Hiring Lab 2024; E, posting analysis)
- US federal disclosure is materiality-based: SEC Item 101(c) requires human capital resources disclosure to the extent material. (SEC 2020; R)

**Success measures.** Pay-gap metrics, compliance deadlines, range coverage, manager/employee question volume and resolution, equity and retention.

### 4.9 Compliance, data protection, and works councils

**What they want.** Lawful processing, transparency, minimal data, retention discipline, security, consultation, and evidence of accountability.

**Evidence**

- UK ICO guidance requires personal data to be adequate, relevant, and limited to what is necessary; retention periods must be justified and records erased or anonymised when no longer needed; access should be limited to staff who need it. (ICO; R)
- The Article 29 Working Party (2017) states employees are seldom in a position to freely give consent due to the dependency in the employment relationship; monitoring requires transparency and a legal basis. (WP 249; R/I)
- German works councils have a co-determination right under BetrVG §87(1)(6) over the introduction and use of technical devices designed to monitor employee behaviour or performance. The EU Works Council Directive 2002/14/EC establishes information and consultation rights. (BetrVG; Directive 2002/14/EC; R)
- NYC LL144 (bias audit, public summary, notice) and the EU AI Act Annex III(4) (high-risk employment AI) constrain automated screening/ranking. (R)
- Public procurement documents make these operational. South Staffordshire College's HR & Payroll Software Specification (Dec 2025) requires UK GDPR/DPA 2018 compliance, role-based access control, data-subject rights, encryption, retention/deletion, audit logging, Article 28 processor terms, ISO 27001:2022 or equivalent, Cyber Essentials Plus, patching/vulnerability testing, and 2FA. (Find a Tender; P; PDF access issue noted)
- NIST Privacy Framework 1.0 (Identify-P, Govern-P, Control-P, Communicate-P, Protect-P) and NIST AI RMF 1.0 (GOVERN, MAP, MEASURE, MANAGE) offer control frameworks. (NIST; R/S)

**Success measures.** Lawful basis documentation, DPIA outcomes, retention compliance, access reviews, audit logs, incidents, works-council agreements, bias-audit completion. These are design gates, not optional features.

### 4.10 IT, data engineers, and people analytics

**What they want.** Clean, integrated, governed data; stable schemas; interoperability; security; and reproducible pipelines.

**Evidence**

- SHRM's 2023 study: only 29% rated data quality high/very high; insufficient resources included data infrastructure (56%) and tools (48%). Data-quality attributes rated: valid 88%, accurate 80%, timely 74%, standardized 73%, consistent 64%, complete 60%, unique 57%. (SHRM 2023; S)
- CIPD's 2022 People Profession survey identified technology/analytical systems as the top barrier to using people analytics (38% UK, 36% Ireland), followed by resources and analytical skills. (CIPD 2022; S)
- HR Open Standards publishes data-exchange standards (4.5 final Feb 2026; 4.6 candidate Oct 2026) covering areas such as HR master data, organization charts, competency definitions, and learning/employment records. (HR Open Standards; S)
- Vendor-neutral analyst evidence suggests self-service portals are common but deep integration and measurement lag. (ScottMadden/APQC 2024; ISG 2023; C)
- ESCO, O*NET, FOAF, W3C ORG, and Wikidata show the value—and the limits—of shared vocabularies. (R/S)

**Success measures.** Data quality dimensions, freshness, lineage, integration coverage, security controls, pipeline reproducibility, query performance, standardization.

### 4.11 Executives and boards

**What they want.** Concise, decision-relevant workforce information: cost, productivity, risk, succession, skills, culture, and compliance. They need context and comparability, not raw dashboards.

**Evidence**

- CIPD's 2023 workforce-reporting study found a collection–review gap: e.g., 42% collect exit-interview data but only 18% say senior leadership reviews it; 47% collect wellbeing data but 26% review it; 43% collect culture/engagement data but 29% review it. 30% say they do not get the full picture; 22% say it is not clear how data connects to organisational priorities. (CIPD 2023; S)
- SHRM Data Watch on succession (original research July 2021) found 64% of HR professionals said their organisation has a succession plan or plans to develop one, versus 97% of business leaders. Among those with a plan, 98% of business leaders said they often/always follow through versus 63% of HR professionals. (SHRM 2024; S; methodology limited)
- SEC human capital disclosure is materiality-based; ISO 30414:2025 expands human-capital reporting areas and baseline metrics; CSRD/ESRS S1 requires extensive own-workforce disclosures (16 disclosure requirements under Delegated Regulation (EU) 2026/1563, applying from FY2027 with optional early application for FY2026). (SEC 2020; ISO 2025; EU 2026/1563; R)
- Deloitte's Global Human Capital Trends reports large leader samples but have inconsistent methodology figures across editions/pages; treat them as consultancy opinion/synthesis, not precise prevalence estimates. (Deloitte 2025/2026; C/O)

**Success measures.** Board discussion frequency, decision impact, succession coverage, materiality-aligned metrics, auditability, comparability. Note that board-level evidence is self-reported and mostly UK/US.

### 4.12 Candidates, alumni, and former employees

**Candidates** are covered in 4.6. Key implications: transparency, pay ranges, response time, human review, and bias-audit compliance.

**Alumni / former employees**

- Gallup's nationally representative US study of 716 voluntary leavers (Nov 2023; ±5pp) found positive exit experience matters: 24% of those extremely satisfied with exit handling said they would be extremely likely to accept a future job offer, versus 4% of those not extremely satisfied. (Gallup 2024; S)
- A Recruit survey in Japan (2,761 HR staff at organisations with ≥30 employees; March 2023) found 12.3% used alumni-network recruiting, while 55.5% accepted rehiring former employees. (Recruit 2023; S; Japanese-language source)
- Data protection retention rules require deleting former-worker data when no longer needed; retaining alumni contact data needs a lawful basis and clear purpose. (ICO; R)
- Vendor/analyst data (e.g., Revelio Labs 2024) suggests rising boomerang hiring, but proprietary methodology limits verification; treat as directional. (C)

**Success measures.** Exit experience, alumni opt-in/engagement, rehire rate, referral rate, retention compliance. Direct evidence from alumni themselves is thin, especially outside Japan/US.

### 4.13 External auditors, regulators, and investors

**What they want.** Verifiable controls, consistent metrics, evidence trails, and compliance with disclosure/consultation obligations. There is little direct survey evidence of auditors' HRIS expectations; the requirements are inferred from regulation and standards.

**Evidence**

- SEC human capital disclosure (materiality-based); ISO 30414:2025; CSRD/ESRS S1 own-workforce disclosures; ICO record-keeping/retention guidance; NYC LL144 bias audits; EU AI Act conformity obligations for high-risk systems. (R/S)
- Public procurement specs include audit logs, role-based access, retention/deletion, encryption, and standards certification. (South Staffordshire College 2025; P)
- HR Open Standards and ESCO/O*NET show the interoperability direction that auditors and data teams benefit from. (S)

**Success measures.** Audit findings, evidence completeness, metric comparability, access review results, incident rates. This stakeholder group is **under-evidenced** in the reviewed literature.

---

## 5. Evidence table

| ID | Source (date) | Geography / segment | Method / sample | Type | Core claim(s) |
|---|---|---|---|---|---|
| E1 | SHRM, *Understanding HR Technology…* (2026-07-09) | Global/US, HR profession | Explainer/definition | I/R | HRIS = core employee records; HRMS adds time/benefits/payroll; HCM spans lifecycle; self-service and manager self-service are core value; HRIS as single source of truth |
| E2 | SHRM, *The Use of People Analytics in HR* (2023; fieldwork 2022) | US, organisations using people analytics | n=2,149 HR pros + n=182 HR execs; unweighted | S/E | 77% at reporting maturity levels 1–2; 29% rate data quality high; 71% execs say essential to strategy; only 57% report profits/savings; 30% have dedicated function; 88% would not trust AI recommendations without rationale |
| E3 | SHRM, *Making Better Tech Decisions* (2026-06-22) | US, HR professionals | Conference-reported survey of >6,000 HR pros | O/I | 30% regret recent HR tech purchase; 29% would recommend primary platform; ~75% of functionality used; 62% employee active use; UX strongest satisfaction predictor; 46% encountered hidden costs |
| E4 | CIPD, *Effective workforce reporting* (2023; fieldwork 2022) | UK, HR and senior decision-makers | n=1,560 online (779 HR / 781 senior; figure-base discrepancy 783/777); YouGov | S/E | Only 12% discuss people matters every board meeting; collection–review gaps (exit 42%/18%, wellbeing 47%/26%); 54% satisfied with people information, 40% positive about data; 30% don't get full picture |
| E5 | CIPD, *Resourcing and talent planning 2024* (2024) | UK, HR/people professionals | n=1,016; YouGov panel; weighted | S/E | 83% recruitment difficulty; 41% saw new recruits resign within 12 weeks; 27% no-shows; 78% increased recruitment tech; 56% developed more talent in-house; 31% clearer career paths |
| E6 | CIPD, *People Profession 2022* (2022; fieldwork Apr–May 2022) | UK (n=1,496) and Ireland (n=125) | YouGov online | S/E | Top people-analytics barriers: technology/analytical systems (38% UK / 36% IE), resources (29%/34%), analytical skills (28%/33%); small Irish sample |
| E7 | CIPD, *Learning at Work 2023* (2023; fieldwork Jan–Feb 2023) | UK, learning practitioners | n=1,108; 91% UK | S/E | Succession planning and future skills are top people focus areas |
| E8 | Sapient Insights Group, 25th HR Systems Survey (2022–23; fieldwork 2022) | Global, HR systems buyers/users | 5,100 initial → 2,515 unique orgs; 37M workers; analyst survey | C/E | ESS adoption 74%, MSS 65%, portals 54%, content 53%; payroll ESS 87%; 65% access HRMS weekly |
| E9 | ISG, *HR Technology and Service Delivery* (2023; press release 2023-04-20) | Global, large firms | n=150 companies, 5,000–50,000+ employees | C/E | Mobile ESS/MSS top initiative 61%; <half chatbots; 28% knowledge base/portal; 2021: <25% very successful at ESS, 10% at MSS; business-value measurement fell to 46% from 64% |
| E10 | ScottMadden/APQC, HR Shared Services Benchmark (2024; 8th cycle completed Jul 2023) | North America primarily | 52 metrics + 31 qual questions; participant count not disclosed; 80% NA centres | C/E | Top quartile HR cost $489/employee vs $600 median vs $846 bottom quartile; 94% have portal; median HR FTE ratio 1:149 |
| E11 | SHRM, *Data Watch: Succession Planning* (2024-02-22; research Jul 2021) | US, HR pros and business leaders | Secondary summary; sample/method limited | S/E | 64% HR vs 97% business leaders say plan exists/planned; 98% vs 63% follow-through; small orgs 46% HR say no plan; large orgs 64% HR say HR drives pipeline decisions |
| E12 | SHRM, *2024 Talent Trends* (2024; fieldwork Jan 2024) | US, all sizes/industries | n=2,366 HR professionals | S/E | >3 in 4 had recruiting difficulty; ~half retention difficulty; 1 in 4 use internal talent marketplace; only 4% of those use AI matching; 54% use pre-employment assessments; 1 in 4 positions required new skills |
| E13 | SHRM, *State of the Workplace 2023–2024* (2024) | US | n=2,028 HR pros (Nov 2023) + n=599 workers | S/E | 49% say succession planning top priority; only 21% say org effective at upskilling/reskilling |
| E14 | Pew Research Center, *AI in Hiring and Evaluating Workers* (2023-04-20; fieldwork Dec 2022) | US adults | n=11,004; ±1.4pp | S/E | 28% favour / 41% oppose AI reviewing applications; 7% favour / 71% oppose AI final hiring decisions; 66% would not apply where AI helps hiring |
| E15 | Horodyski (2023), *Computers in Human Behavior Reports* | Job seekers, 12 nationalities | n=552; Prolific; Nov–Dec 2021 | A/E | Applicants perceive AI hiring positively on usefulness/ease of use; concerns about nuance, accuracy, reliability; non-probability sample |
| E16 | Sofi, Al-Fattal & Fan (2025), *Psychology International* | UK, large organisations (manufacturing, finance, public admin, professional services) | 25 qualitative interviews | A/E | Six themes: interpersonal trust, role identity, leadership influence, culture, emotional resistance, usefulness–utility gap; managers often excluded from design/training |
| E17 | Tursunbayeva et al. (2017), *JAMIA* | Health care, international literature | Systematic evidence review | A/E | Benefits expected around strategic orientation, efficiency, empowerment, service delivery, standardization, compliance; only 5 studies reported achieved benefits; negative manager workload/role findings; catastrophic failure example |
| E18 | Marler & Boudreau (2017), *IJHRM* | Academic HR analytics literature | Evidence-based review: 60 articles, 14 quality peer-reviewed | A/E | Evidence links HR analytics adoption to performance but adoption very low and evidence sparse |
| E19 | Angrave et al. (2016), *HRM Journal* | UK/international commentary | Provocation based on literature/practitioner engagement | A/I | HR analytics unlikely to deliver transformational change; risk of excluding HR from strategy and harming employee interests; not an empirical study |
| E20 | Zhou et al. (2022), *HRM Review* | International e-HRM literature | Meta-analysis | A/E | System usefulness, resources, user knowledge, social influence positively relate to e-HRM adoption; e-HRM positive performance effect; moderated by national ICT/human capital |
| E21 | CIPD/Workday, *People analytics: Driving business performance with people data* (2018; fieldwork Feb–Apr 2018) | UK/Ireland, US, MENA, South-East Asia | n=3,852 business professionals; online cross-sectional | C/E | Early people-analytics adoption/perception benchmark; vendor-supported survey; lower weight |
| E22 | Deloitte, *The skills-based organization* (2022-09-07) | Global, cross-industry | 1,021 workers + 225 business/HR execs; ~12 interviews | C/E | Strong preference for skills-based models; fewer than 1 in 5 adopting to significant extent |
| E23 | WTW, *2024 Pay Transparency Survey* (2024-09; fieldwork Jun 2024) | Global + North America | n=1,674 global; n=527 NA | C/E | Regulatory requirements top driver (73% NA / 69% Europe); pay ranges shared with external (75%) and internal (69%) candidates; expected rise in manager/employee questions |
| E24 | Indeed Hiring Lab (2024-10-23) | US, job postings | Posting analysis, Sept 2024 | E/E | 57.8% of US postings included salary info, up from 52.2% in 2023; state laws drive increases |
| E25 | EU Pay Transparency Directive (EU) 2023/970 | EU | Legislation | R/E | Pay-gap reporting for employers ≥100 workers; annual ≥250 from Jun 2027; 3-yearly 150–249 from Jun 2027 and 100–149 from Jun 2031 |
| E26 | Gallup, *Enhancing the Employee Exit Experience* (2024-07-15) | US, voluntary leavers | n=716 (Nov 2023; ±5pp); CHRO n=150 | S/E | 24% of extremely satisfied exit-experience leavers would be extremely likely to accept a future offer vs 4% of others |
| E27 | Recruit, *Alumni survey* (2023-09-20) | Japan, organisations ≥30 employees | n=2,761 HR staff; March 2023 | S/E | 12.3% use alumni-network recruiting; 55.5% accept rehiring former employees |
| E28 | ICO, *Collecting and keeping employment records* (updated 2025-02-05; page metadata 2026-06-16) | UK | Regulator guidance | R/E | Data minimisation: adequate, relevant, limited; storage limitation; limit access; retention schedule |
| E29 | Article 29 WP, Opinion 2/2017 (WP 249; 2017-06-08) | EU | Regulator opinion | R/I | Employees seldom freely consent; monitoring requires legal basis and transparency |
| E30 | EU AI Act, Annex III(4) | EU | Legislation | R/E | Recruitment/selection, promotion/termination, task allocation, and performance/behaviour monitoring AI are high-risk |
| E31 | NYC DCWP, Local Law 144 FAQ | New York City | Regulator guidance | R/E | Bias audit within one year, public summary, notices for automated employment decision tools; effective 2023; enforcement Jul 5 2023 |
| E32 | EU Delegated Regulation 2026/1563 (2026-07-03; in force 2026-11-10) | EU | Legislation | R/E | Simplified ESRS replaces Annex I of 2023/2772; ESRS S1 own workforce has 16 disclosure requirements; applies FYs beginning on/after 2027, optional FY2026 |
| E33 | SEC, *Modernization of Regulation S-K* (2020-10-08) | US public companies | Final rule | R/E | Item 101(c) human capital resources disclosure to extent material |
| E34 | ISO/TC 260, ISO 30414:2025 news (2025-08-24) | International | Standard news page | S/R | Second edition expands human-capital reporting scope; reported 11 areas/14 baseline metrics; full standard paywalled |
| E35 | NIST Privacy Framework 1.0 (2020-01-16); NIST AI RMF 1.0 (2023-01) | US/international | Framework | S/R | Privacy functions Identify-P/Govern-P/Control-P/Communicate-P/Protect-P; AI functions GOVERN/MAP/MEASURE/MANAGE |
| E36 | HR Open Standards 4.5 final (2026-02-05), 4.6 candidate (2026-10-09) | International | Standards | S/R | Data exchange schemas incl. HR master data, organization chart, competency definitions, LER-RS |
| E37 | ESCO occupations 1.0.9; O*NET v31.1 | EU / US | Classifications | S/R | ESCO 2,942 occupations mapped to ISCO-08, 28 languages; O*NET detailed occupation/skill database |
| E38 | South Staffordshire College, HR & Payroll Software Specification (2025-12-15) | UK further education | Public procurement | P/E | 721 employees, 5 campuses; requires UK GDPR/DPA, RBAC, DSR, encryption, retention/deletion, audit logs, Art 28 terms, ISO 27001:2022 or equivalent, Cyber Essentials Plus, patching/testing, 2FA |
| E39 | Scientific Data, cross-verified notable people database (2022-06-09) | Global, 3500 BC–2018 AD | Dataset/research | A/E | 2.29M notable people; documented Anglo-Saxon bias in English Wikipedia; ~1% errors in lower notability; not a representative workforce |
| E40 | Darari et al., CEUR-WS Vol 4108 paper 8 (2025-11) | Wikidata workshop | Workshop paper | A/I | Wikidata >118M entities, >2.3B edits; explores Wikidata for HRM; workshop, not peer-reviewed journal |
| E41 | BetrVG §87(1)(6); EU Works Council Directive 2002/14/EC | Germany / EU | Legislation | R/E | Works council co-determination over monitoring technology; information and consultation rights |
| E42 | Deloitte Global Human Capital Trends 2025/2026 | Global | Consultancy survey/report; methodology figures inconsistent across editions | C/O | Large-sample leadership survey; use only as directional synthesis |

---

## 6. Cross-cutting synthesis

### 6.1 Operational core, not analytical crown jewels

Across professional-body surveys, analyst benchmarks, academic reviews, and procurement documents, the dominant jobs-to-be-done are:

1. Hold accurate, secure, access-controlled worker and employment records.
2. Let employees and managers update and view data with minimal friction.
3. Support compliance, retention, consultation, and audit.
4. Integrate with payroll, benefits, recruiting, learning, and other systems.
5. Produce reliable operational and management reporting.

Analytics and AI appear as aspirations layered on top, often constrained by weak data quality and limited skills. SHRM's finding that 77% of organisations using people analytics are still at reporting maturity levels 1–2 is consistent with academic reviews finding low adoption and sparse evidence of transformation. (SHRM 2023; Marler & Boudreau 2017; Angrave et al. 2016)

### 6.2 Data quality and integration are the binding constraint

Only 29% of SHRM's respondents rated data quality high/very high, and data infrastructure/tools were cited as resource gaps. CIPD respondents cited technology/analytical systems as the top barrier to analytics. HR Open Standards, ESCO, and O*NET show the interoperability and taxonomy infrastructure that robust people analytics depends on. TK-KG's semantic layer is a strength conceptually, but it is not a substitute for data quality, lineage, or master-data governance. (SHRM 2023; CIPD 2022; HR Open Standards; ESCO; O*NET)

### 6.3 Self-service and UX determine adoption

Self-service is the most commonly adopted HR technology category, yet perceived success is modest. ISG reports low "very successful" self-service adoption, and SHRM's 2026 research identifies UX/ease of use as the strongest satisfaction predictor. Managers need role clarity and trust, not just a UI. (Sapient 2022–23; ISG 2023; SHRM 2026; Sofi et al. 2025)

### 6.4 Trust, privacy, and compliance are prerequisites

Employees and candidates distrust opaque AI (Pew 2023; SHRM 2023). Regulators require data minimisation, retention discipline, transparency, and lawful bases; works councils can block monitoring technology; NYC and the EU regulate automated employment decisions; pay transparency and workforce reporting create mandatory data flows. Any stakeholder-facing HR tool needs access control, audit logs, retention/deletion, provenance, and explainability from the start. (ICO; WP 249; BetrVG; EU AI Act; NYC LL144; EU 2023/970; SEC 2020; ISO 30414:2025; South Staffordshire College 2025)

### 6.5 Skills and succession: real priority, fragile evidence base

Succession planning is widely named as a priority, and internal talent development/career paths are increasing. But formal succession plans are often absent, HR and business leaders disagree on whether plans exist, and skills-based organisation adoption remains limited. Succession ranking is also legally and ethically sensitive: it can encode bias if based on sparse or proxy data, and it should be decision support with human review, not automated decision-making. (SHRM 2024 Data Watch; SHRM 2024 Talent Trends; SHRM State of the Workplace; CIPD 2024; Deloitte 2022; EU AI Act; NYC LL144)

### 6.6 Buyer behaviour: high regret, partial use, cost surprises

The 2026 SHRM conference-reported figures—30% regret, 29% would recommend, ~75% functionality used, 62% employee active use, hidden costs, and longer implementations—align with CIPD and ISG evidence of reporting and adoption gaps. They are directional, but the pattern is consistent: buying software does not equal getting value. (SHRM 2026; CIPD 2023; ISG 2023)

### 6.7 Relationship and network analysis: plausible niche, weak direct demand

No primary source in this review shows broad buyer demand for graph-based reporting-path, overlap, or cross-company relationship queries as a core HRIS requirement. CQ3/CQ4-style analysis is more plausible for collaboration/team design, conflict-of-interest checks, alumni/referral networks, or research/teaching. It is also among the most privacy-sensitive because it can reveal relational and monitoring-adjacent information. Treat it as an exploratory/research capability, not a headline HRIS feature. (Interpretation; supported by privacy constraints in ICO, WP 249, BetrVG)

---

## 7. Contradictions, weak evidence, missing voices, and access limits

### 7.1 Contradictions and tensions

| Tension | What the evidence shows | How to read it |
|---|---|---|
| **Analytics investment vs low maturity** | Strong rhetorical emphasis on people analytics/AI, but 77% of users are at reporting levels 1–2 and only 57% of HR execs report profits/savings (SHRM 2023) | Aspiration exceeds capability; data quality and skills are bottlenecks |
| **Succession priority vs plan absence** | 49% of HR pros call succession a top priority (SHRM 2024); 64% of HR pros vs 97% of business leaders say a plan exists/planned (SHRM Data Watch 2024) | Perception gap and definitional differences; do not treat either figure as objective plan prevalence |
| **Skills-based optimism vs adoption** | Strong preference for skills-based models; fewer than 1 in 5 adopting significantly (Deloitte 2022) | Directional interest, not mainstream practice; consultancy survey |
| **Pay transparency push vs compliance** | Employers report sharing pay ranges; Indeed shows growth in salary postings; NY Fed finds roughly a quarter of covered postings still lack salary info (2025) | Regulatory pressure real, compliance uneven |
| **Self-service ubiquity vs success** | High ESS/MSS deployment; low perceived success rates (ISG 2023; SHRM 2026) | Deployment ≠ adoption/value |
| **HRIS definitions** | Vendors blur HRIS/HRMS/HCM boundaries; SHRM gives one clear taxonomy (2026) | Use SHRM's taxonomy as a working definition, note market ambiguity |
| **AI recruitment attitudes** | Job seekers in Horodyski (n=552) are positive on usefulness; US public in Pew (n=11,004) is strongly sceptical of AI hiring decisions | Different samples/questions/countries; neither is universal; candidate deterrence is a real risk |
| **Deloitte Human Capital Trends methodology** | Public press releases/pages cite different sample sizes across editions; some figures do not reconcile | Treat as consultancy synthesis, not precise prevalence |

### 7.2 Weak evidence

- **Vendor/consultancy surveys** (Sapient, ISG, ScottMadden/APQC, WTW, Deloitte, CIPD/Workday) vary in transparency and have commercial interests. Use for directional patterns and triangulate.
- **SHRM 2026 regret data** is conference-reported, not a standalone methodology report.
- **SHRM Data Watch succession** is a secondary summary with limited method detail and a 2021 fieldwork date.
- **Sofi et al. 2025** is qualitative (25 UK managers) and not statistically generalisable, though it is the most direct recent manager-voice study found.
- **Tursunbayeva et al. 2017** focuses on health care and found only 5 studies reporting achieved benefits.
- **Marler & Boudreau 2017** found only 14 quality peer-reviewed articles among 60, indicating a sparse evidence base.
- **Angrave et al. 2016** is explicitly a provocation/commentary, not an empirical study.
- **Horodyski 2023** uses a non-probability Prolific sample of AI-tool users; not population-representative.
- **Recruit 2023** is Japan-only, HR-respondent only.
- **South Staffordshire College procurement** is one UK further-education example, not representative of all sectors.
- **ISO 30414:2025** full requirements were not accessed (paywalled).

### 7.3 Missing voices

- **Employees**: few direct qualitative studies of employees' lived experience with HRIS; most evidence is survey percentages or regulator/advocacy positions.
- **Candidates**: Pew and Horodyski provide candidate perspectives, but not much on ATS usability or rejection experiences.
- **Alumni**: little independent, non-vendor research on alumni network value; Japan/US evidence only.
- **External auditors/investors**: no direct interviews; requirements inferred from regulation/standards.
- **Works councils / employee representatives**: legal rights documented, but little empirical evidence on how HRIS procurements actually negotiate co-determination.
- **Global South / non-Western contexts**: very limited coverage; Wikidata itself skews to Western/notable populations.
- **Small and medium enterprises**: most surveys focus on large organisations or have limited SME subgroup analysis; SHRM Data Watch shows small-org succession gaps.
- **Disabled candidates/employees and accessibility**: regulatory expectations exist, but little HRIS evidence in the sources reviewed.

### 7.4 Access limits

- ISO 30414:2025 full standard not accessed; official ISO/TC 260 news page used.
- ICO pages returned 403 to automated fetch; primary text verified via search-indexed ICO content and ICO PDFs.
- Taylor & Francis/Wiley/Elsevier full texts for several academic articles were paywalled; abstracts, verified summaries, and open accepted versions used where available.
- South Staffordshire College procurement PDF download failed (curl exit 56); text verified via search-indexed notice attachment.
- `projectmem` tooling was unavailable; repository context was read directly.
- Deloitte Global Human Capital Trends methodology details were not fully reconciliable across public pages; treated as consultancy opinion.

---

## 8. Implications for TK-KG

### 8.1 What the project currently is (evidence from repo)

- **Data**: a local Wikidata snapshot of public figures' employment history (person, company, start/end, role label), plus a deterministic synthetic layer for reporting lines (`hr:reportsTo`), projects and collaboration, skills, some positions, `isManagerial`, `isKeyPosition`, and org units. Synthetic records are explicitly "demonstrative, not claims about the real people" and must not overwrite source-backed values. (`SPEC-data-pipeline.md`)
- **Ontology**: seven classes, fourteen properties, aligned in seven places to FOAF/ORG; no reasoner; `reportsTo` is functional (one direct manager). (`docs/ontology.md`)
- **Queries**: six saved queries implementing CQ1–CQ5; result columns stable; CQ5 lexicographic ranking. (`SPEC-queries.md`)
- **Web app**: read-only local course demo; no auth; authentication and serving real HR data are explicitly out of scope/deferred; no write path; one-hop neighbourhood; six saved queries only. (`SPEC-web-app.md`)
- **Validation**: SHACL shapes and offline validation reports. (`SPEC-shacl-validation.md`)

### 8.2 Alignment with real-world expectations

| Real-world expectation | TK-KG status | Assessment |
|---|---|---|
| Core employee/employment records | Partial: public-figure employment histories from Wikidata | Not an HR system of record; data is notable-person, incomplete, and not authoritative for HR decisions |
| Org/reporting structure | Synthetic only | Demonstrates query pattern, not real org data; high misinterpretation risk when attached to real named people |
| Data quality and provenance | SHACL validation; Wikidata badges; synthetic layer separated in spec | Good research hygiene; no lineage UI, no source-level confidence, no HR master-data controls |
| Self-service / manager workflows | None | Major gap for HRIS fitness |
| Compliance/privacy/security | Read-only, no auth, public data + synthetic | Adequate for a local public-data demo; insufficient for real HR data |
| Reporting/analytics | SPARQL, saved queries, entity pages, quality page | Useful research/demo capability; limited operational reporting |
| Skills/succession | Minimal synthetic skills; lexicographic CQ5 ranking | Demonstrates feasibility only; not valid for real succession decisions |
| Interoperability | RDF/SPARQL, FOAF/ORG alignment, code-only, no HR standards import | Strong semantic-web foundation; lacks HR Open Standards/ESCO/O*NET import/export |
| Explainability/fairness | Queries expose matched skills/managerial months/projects; no fairness testing | Good transparency potential; no bias/equity analysis or human-review workflow |

### 8.3 Assessment of the business-level flaws hypothesis

| Hypothesis | Verdict | Evidence / nuance |
|---|---|---|
| "It is a course PoC with synthetic reporting/skills data" | **Confirmed** | `SPEC-data-pipeline.md` says reporting, projects, skills, `isManagerial`, `isKeyPosition`, org units are synthetic; only employment rows/company/labels/titles (where present) are real |
| "It uses Wikidata public figures" | **Confirmed, with caveats** | Wikidata has >118M entities; notable-people dataset shows 2.29M people, Anglo-Saxon bias, ~1% bottom-distribution errors, and non-representativeness for workforce analysis (Scientific Data 2022; CEUR 2025) |
| "No real HR data/PII" | **Confirmed** | This is a privacy strength for the demo but blocks validation against real HR workflows and makes stakeholder claims speculative |
| "No auth/access control" | **Confirmed** | Auth/RBAC is explicitly deferred in `SPEC-web-app.md` because the store holds public Wikidata + synthetic data; trigger is real HR data |
| "Sparse data" | **Confirmed** | Wikidata role labels are sparse (fallback synthetic positions); CQ1/CQ3/CQ5 results depend heavily on synthetic links |
| "CQ-shaped scope" | **Confirmed** | Six saved queries cover CQ1–CQ5; no dashboards, editing, workflow, exports, integrations, or admin; web app says dashboards are deferred until a manager needs one page of answers |
| "No payroll/ESS/ATS/workflows" | **Confirmed** | None of these capabilities exist; web app is read-only and local |
| "Misleading if presented as HRIS" | **Partly confirmed / risk** | Specs are explicit that it is a local course demo and synthetic data is demonstrative; the risk is external framing, not internal documentation. Synthetic reporting lines among real named public figures are especially easy to misread |
| "Unclear buyer/user" | **Confirmed** | Primary indirect users are described as HR staff/managers asking CQ1–CQ5, but evidence shows those users prioritise records, workflows, compliance, and self-service. The realistic current users are course/research users and data/ontology learners |

**Conclusion:** The project's most serious business flaw is **category/fitness misalignment**, not query correctness. It is an honest research prototype if positioned as such, but a fragile product proposition if judged against HRIS/HRMS buyer expectations. Synthetic relations attached to real names amplify reputational and ethical risk. The CQs are a useful analytical slice but not the centre of gravity of real HR technology demand.

### 8.4 Architecture implications (what real-world requirements would demand)

The following are **requirements for consideration**, not approved changes. Any real HR data or stakeholder-facing production use would require a spec change and user approval.

**Non-negotiable for real HR data (trust boundaries)**

1. **Authentication, RBAC/ABAC, and least privilege**, including manager/employee/HR/admin scopes and field-level restrictions.
2. **Encryption** in transit and at rest; secret management; secure deployment (no local-only assumptions).
3. **Audit logging** of access, queries, exports, and changes; tamper-evident or immutable storage where appropriate.
4. **Data minimisation and purpose limitation**: collect only necessary fields; avoid sensitive attributes unless lawful basis and necessity are documented.
5. **Retention and deletion**: configurable retention schedules, erasure/anonymisation, and data-subject request workflows.
6. **Processor/controller governance**: DPAs/Article 28 terms, subprocessor list, data residency, incident response.
7. **Provenance and lineage**: source, timestamp, method, confidence, and separation of real vs synthetic/inferred data; UI must never present synthetic relations as facts.
8. **Validation and quality controls**: SHACL is a start, but needs completeness, freshness, uniqueness, consistency, and reconcile/exception workflows.
9. **Fairness/explainability**: bias testing, human review, appeal/correction paths, and no automated high-risk decisions without legal assessment (EU AI Act, NYC LL144, local law).
10. **Interoperability**: import/export aligned to HR Open Standards, ESCO/O*NET, payroll/ATS/LMS integrations, and standard identity/SSO.

**Operational capabilities real buyers expect**

- Master-data management and editable employee/employment records.
- Employee and manager self-service (mobile-friendly, accessible).
- Org chart/position management with effective dating and matrix/manager relationships.
- Workflows, approvals, case management, and notifications.
- Reporting/dashboards, exports, and scheduled distribution.
- Configurable roles, org units, locations, and jurisdiction rules.
- Integration/API layer and monitoring.
- Localization/language and statutory compliance.
- Accessibility (WCAG 2.2 AA at minimum for public-facing/employee-facing UI).

**Architecture implications specific to TK-KG's current design**

- **Synthetic/real mixing**: separate graphs or named graphs with explicit provenance and UI warnings; CQ results should label which triples are Wikidata-backed vs synthetic. Currently the spec separates them conceptually, but the UI and query results should make this unavoidable.
- **Single-manager model**: real organisations have matrixed and dotted-line reporting; `reportsTo` is functional. Adding matrix relationships would require ontology/spec change and privacy review.
- **SPJ/query exposure**: a read-only SPARQL console over real HR data would be a data-exfiltration risk. Real deployment would need a constrained query layer, allow-lists, row/field-level security, and rate/limit controls.
- **Temporal model**: current employment means absence of `endDate`; real HR systems need effective-dated history, corrections, and as-of reporting. CQ2/CQ4 already use `?asOf`, which is a good foundation.
- **Skills model**: synthetic three-skill world vs validated competency frameworks (ESCO/O*NET/HR Open Standards) needs mapping, evidence, proficiency, and verification.
- **CQ5 succession**: ranking by matched skills, managerial months, led projects, and holder-chain is transparent but simplistic and potentially biased. Real use would require performance/readiness evidence, calibration, adverse-impact analysis, employee consent/notice, and human decision-making. Keep it as candidate discovery, not succession decision.
- **Performance/scale**: Oxigraph local store is fine for a course demo; production needs backup, HA, monitoring, and query performance tuning.

### 8.5 Business and positioning options (CQ1–CQ5 preserved)

All options keep CQ1–CQ5 definitions, parameters, semantics, expected results, and saved-query access intact. None authorises code or spec changes now.

| Option | What it means | Effort/risk | Trade-offs | Recommendation |
|---|---|---|---|---|
| **A. Honest research/teaching prototype** | Keep current scope; frame as a semantic-web/HR-analytics research artefact; strengthen docs/UI disclaimers that reporting/projects/skills are synthetic and that results are not HR decisions; add explicit "not an HRIS" positioning | Low effort, low risk | Not a commercial/product path; limited direct stakeholder value; still limited by Wikidata bias | **Recommended now** |
| **B. Privacy-safe analytical add-on (spec first)** | If the team wants stakeholder relevance, write a new spec for a decision-support slice: provenance labels, RBAC/auth, retention/deletion, audit logging, validated import from consented HR extracts, explainable succession review with human oversight; keep CQ1–CQ5 unchanged | Medium-high effort and compliance risk | Requires real data governance, security, legal review, and likely new dependencies/infra; still not full HRIS; scope creep risk | Consider only after user approval and stakeholder validation |
| **C. Extend CQs / add adjacent analytics** | Add new CQs (e.g., skills coverage, manager span, data-quality coverage, succession readiness evidence) alongside CQ1–CQ5; preserve existing CQs unchanged | Medium effort, medium risk | Requires spec/ontology changes and user approval; risks piling analytics onto weak data foundations | Only with explicit user approval; not now |
| **D. Pivot to HRIS core** | Build system-of-record features, ESS/MSS, workflows, compliance, integrations | Very high effort/risk | Out of course scope, contradicts current constraints; better served by commercial HRIS | **Not recommended** |

**Recommended next decision for the user:** adopt Option A now; decide separately whether to commission a discovery/spec for Option B or C. Do not describe the current system as an HRIS/HRMS/HCM or as production-ready HR analytics.

### 8.6 What not to do

- Do not remove, rename, merge, weaken, or repurpose CQ1–CQ5.
- Do not serve real HR data or add auth casually; those are coupled and require a spec, threat model, and legal review.
- Do not present synthetic reporting/projects/skills as facts about real public figures.
- Do not use CQ5 output as an automated succession/hiring/promotion decision.
- Do not claim GDPR/UK GDPR compliance, fairness, or accuracy without evidence and controls.
- Do not market the prototype as an HRIS/HRMS/HCM replacement.
- Do not commit generated data, real HR data, or PII.

---

## 9. Open questions and stakeholder interview guide

### 9.1 Open questions for the project team

1. Who is the intended audience for the web app: course assessors, researchers, HR practitioners, or a future product buyer?
2. Is the synthetic layer acceptable as permanent demo scaffolding, or should any real data be introduced? Under what governance?
3. Which CQs, if any, would real HR users actually pay for or use weekly—and in what workflow?
4. Should synthetic relationships be hidden or clearly badged in query results and entity pages?
5. Is there appetite for a privacy/security spec and access-control work, given that it is currently explicitly deferred?
6. What would success look like for this project: learning outcomes, research publication, a working demo, or stakeholder validation?

### 9.2 Interview guide (if primary research is approved)

Ask 8–12 stakeholders across HR leadership, HR operations, line managers, employees, TA, L&D, reward, compliance/works councils, IT/analytics, and alumni/former employees. Do not collect personal data without consent and retention plan.

**Core questions**

1. Walk me through the last time you needed people data or an HR transaction. What did you do, and where did it break?
2. What HR data do you trust, and what do you double-check? Why?
3. Which HRIS features do you use weekly, and which do you avoid? What would make you use more?
4. What decisions do you make with people data—operational, managerial, or strategic? What evidence is missing?
5. How do you handle privacy, retention, access requests, and employee consultation today? What constraints block new tools?
6. What happens when a manager or employee disputes data or a recommendation? Who reviews it?
7. For succession/internal mobility: how are candidates identified today, who decides, and what evidence matters? What would make a tool unacceptable?
8. For candidates and alumni: what information and treatment matter most? How do you measure fairness and experience?
9. What would make you trust an analytics/AI output enough to act on it? What would make you reject it?
10. What would you never want an HR system to infer, display, or automate?
11. If you could delete one HR tool or process, what would it be and why?
12. What does success look like one year after adopting a new HR tool—and who measures it?

**Hypotheses to test**

- Operational reliability and manager/employee self-service outrank advanced analytics.
- Privacy/works-council constraints are often decisive in Europe.
- Succession candidate discovery is wanted, but automated ranking is not trusted.
- Synthetic/graph-style relationship analytics has niche research/collaboration value, not mainstream HRIS demand.
- Buyers regret purchases mainly because of usability, integration, and change management, not missing features.

---

## 10. Adversarial self-review

This section records deliberate attempts to falsify the draft's material claims and implications.

| Claim / implication attacked | Counter-argument / disconfirming evidence | Result | Change made |
|---|---|---|---|
| **"HR buyers widely regret purchases (30%) and few recommend (29%)"** | Single conference-reported SHRM item; methodology not published; "regret" wording unknown; self-selected conference audience possible | **Weakened** | Downgraded to directional/indicative; triangulated with CIPD/ISG adoption/measurement gaps; not used as sole basis |
| **"Analytics maturity is low (77% at levels 1–2)"** | SHRM sample only includes organisations using people analytics, is unweighted, and maturity definitions are survey-specific; high-performing orgs may be underrepresented | **Partially survived** | Kept as strong evidence for *adopting* organisations, with caveats; corroborated by Marler & Boudreau low adoption and Angrave critique, but note sparse academic evidence |
| **"Managers are excluded / HRIS burdens managers"** | Sofi et al. is 25 interviews in 5 UK large orgs; qualitative; possible selection bias; Tursunbayeva is health-care-specific and old | **Survived as qualitative** | Retained as a strong qualitative theme, not a population prevalence claim; added triangulation with ISG manager self-service success and SHRM UX |
| **"Succession is a top priority but plans are absent"** | SHRM Data Watch is 2021 research summarized in 2024; HR vs business leader samples may differ in role/definition; 49% priority figure from different SHRM survey; could be wording effects | **Revised** | Reframed as a "priority–perception–action gap," not objective plan prevalence; flagged methodology limits |
| **"Data quality is the binding constraint"** | SHRM data quality question is self-reported; CIPD barriers combine people/process; some orgs may have good data and still struggle with adoption | **Survived with nuance** | Kept but added adoption/UX/skills as co-constraints; avoided monocausality |
| **"CQ5 is valuable for succession"** | CQ5 uses synthetic skills, simple lexicographic ranking, and no performance/readiness/fairness evidence; automated ranking could violate EU AI Act high-risk obligations and bias law; could harm employees | **Revised** | Reframed CQ5 as candidate discovery/demo only; added fairness/human-review/legal caveats; no claim of real succession validity |
| **"CQ3/CQ4 relationship analytics is a real HRIS need"** | No direct buyer-demand evidence found; high privacy/works-council risk; core HRIS buyers prioritise records/self-service/compliance | **Weakened** | Downgraded to exploratory/research niche; flagged privacy risk |
| **"CQ2 is useful"** | Tenure/role reporting is standard in HRIS/people analytics; not a differentiator; privacy-sensitive in some contexts | **Weakened** | Positioned as basic analytical query, not headline value |
| **"Pay transparency pressure is widespread"** | WTW is a vendor/consultancy survey; Indeed measures postings not compliance; NY Fed finds ~quarter noncompliant; EU deadlines are future | **Partially survived** | Kept regulatory direction; added compliance-gap and vendor caveats; avoided claiming universal employer compliance |
| **"Skills-based organisations are taking over"** | Deloitte is consultancy research; fewer than 1 in 5 adopting significantly; definition ambiguity; no independent prevalence benchmark | **Rejected as stated** | Replaced with "directional experimentation; adoption limited"; labelled consultancy |
| **"GDPR requires X design"** | Legal requirements vary by jurisdiction/context; this is not legal advice; ICO guidance is UK-specific; works councils vary | **Revised** | Converted to design-consideration list and jurisdiction-specific caveats; recommended legal review; did not assert universal compliance checklist |
| **"Wikidata is a good workforce data source"** | Scientific Data documents notability bias/errors; Wikidata is encyclopedic, not HR; public figures not representative; synthetic links not real | **Rejected as HR data source** | Kept only as transparent open-data demonstration with explicit bias/provenance limits |
| **"HRIS categories are clear"** | Vendors blur HRIS/HRMS/HCM; definitions vary; SHRM is a professional body, not a regulator | **Survived with caveat** | Used SHRM taxonomy as working definition and noted market ambiguity |
| **"Deloitte Human Capital Trends gives global prevalence"** | Methodology/sample figures inconsistent across public pages/editions | **Rejected for prevalence** | Included only as consultancy synthesis, flagged inconsistency |
| **"External auditors demand these exact HRIS features"** | No direct auditor interviews; inference from regulation/standards; requirements are org/context-specific | **Weakened** | Labelled as inferred/under-evidenced; added to missing voices |

**What changed in the draft as a result**

- Removed any implication that TK-KG could function as an HRIS/HRMS/HCM.
- Downgraded CQ3/CQ4/CQ2 as market differentiators; kept CQ5 as a plausible but high-risk analytical slice.
- Added explicit synthetic-provenance/misinterpretation risk and UI labelling recommendation.
- Softened prevalence claims from conference/vendor/consultancy sources.
- Added compliance/legal caveats and relevant jurisdictions.

**What remains uncertain**

- True prevalence of HR tech buyer regret and active-use rates.
- Whether managers' negative HRIS experience generalises beyond UK large organisations.
- Whether organisations would pay for graph-based relationship analytics.
- How external auditors and works councils view HRIS features in practice.
- Actual demand for alumni/offboarding modules versus anecdotal interest.
- The precise current CSRD/ESRS reporting burden for smaller employers and non-EU multinationals.
- Long-term effects of AI Act/NYC LL144 enforcement on HR tech design.

---

## 11. Verification log

**Status:** Material claims checked against source text or primary search-indexed sources on 2026-12-22. Confidence is stated per item: High = primary source text verified and method clear; Medium = verified but scope/method/access caveats; Low = indicative/limited.

| Claim checked | Source re-checked | Result | Unresolved / caveat | Confidence |
|---|---|---|---|---|
| HRIS/HRMS/HCM definitions and self-service value | SHRM explainer URL | Verified page and wording | Taxonomy is professional-body usage, not legal | High |
| People analytics maturity, data quality, AI trust stats | SHRM PDF (downloaded and text-extracted) | Verified sample, fieldwork dates, percentages | Sample only analytics users; unweighted | High (for reported sample) |
| Buyer regret/functionality/active-use stats | SHRM news article | Verified article wording and >6,000 sample statement | Conference-reported; no standalone methodology | Medium |
| CIPD board reporting/collection–review gaps | CIPD PDF (downloaded and text-extracted) | Verified n=1,560, YouGov dates, percentages | Report text n=779/781 vs figure bases 783/777 discrepancy | High (with noted discrepancy) |
| CIPD resourcing stats | CIPD PDF (downloaded and text-extracted) | Verified n=1,016, YouGov, percentages | UK only; self-report | High |
| CIPD People Profession barriers | CIPD PDF URL | Verified UK/Ireland samples and percentages | Small Irish sample (n=125) | High |
| CIPD Learning at Work 2023 | CIPD PDF | Verified n=1,108, 91% UK, Jan–Feb 2023 | Succession focus is qualitative ranking | Medium-High |
| Sapient adoption stats | Sapient white paper | Verified 2,515 orgs, 37M workers, fieldwork 2022, percentages | Analyst survey; vendor-agnostic claim not independently audited | Medium |
| ISG self-service and measurement stats | ISG PDF/press release | Verified n=150, percentages and 2021 comparison | Consulting firm survey; large firms only | Medium |
| ScottMadden/APQC HR cost and portal stats | PDF (downloaded and text-extracted) | Verified $489/$600/$846, 94% portal, 8th cycle Jul 2023, 80% NA | Participant count not stated; share of HR FTE 1:149 noted | Medium |
| SHRM Data Watch succession figures | SHRM page | Verified 64%/97%, 98%/63%, small-org 46%, large-org 64% | Original research Jul 2021; limited method | Medium-Low |
| SHRM 2024 Talent Trends | SHRM PDF (downloaded and text-extracted) | Verified n=2,366, fieldwork Jan 2024, figures | US HR respondents; self-report | High |
| SHRM State of the Workplace 2023–24 | SHRM PDF URL | Verified n=2,028 HR pros, n=599 workers, figures | Weighted panel/online; self-report | Medium-High |
| Pew AI hiring attitudes | Pew topline PDF and report | Verified n=11,004, Dec 12–18 2022, ±1.4pp, exact percentages | US adults, not candidates only | High |
| Horodyski job-seeker study | DOI/abstract | Verified n=552, 12 nationalities, Prolific, Nov–Dec 2021 | Non-probability sample; exact sub-percentages not all quoted | Medium |
| Sofi et al. manager HRIS study | DOI/abstract | Verified 25 interviews, 5 UK large orgs, six themes | Qualitative; theme counts not quoted verbatim | Medium |
| Tursunbayeva et al. health-care review | DOI/abstract | Verified systematic review, 24(3):633–654, 5 studies reporting achieved benefits | Health care only; older studies | Medium |
| Marler & Boudreau 2017 | DOI/abstract | Verified 60 articles, 14 quality peer-reviewed, low adoption/sparse evidence | Paywalled full text; abstract and verified summaries | High (for abstract claim) |
| Angrave et al. 2016 | DOI/abstract/open accepted version | Verified provocation, 26(1):1–11, key argument | Not empirical | High |
| Zhou et al. 2022 meta-analysis | DOI/abstract | Verified antecedents and positive performance relationship | Paywalled full text | Medium-High |
| Deloitte skills-based organisation | Deloitte page | Verified n=1,021 + 225, global, fewer than 1 in 5 | Consultancy survey; methodology not independent | Medium |
| WTW pay transparency | WTW press releases/FAQ | Verified global n=1,674, NA n=527, June 2024, percentages | Vendor/consultancy; regional figures differ by release (69% vs 73%) | Medium |
| Indeed salary transparency | Indeed Hiring Lab page | Verified 57.8% Sept 2024, methodology | US job postings only | High |
| EU Pay Transparency thresholds | EUR-Lex directive 2023/970 | Verified thresholds and dates | Member-state implementation may vary | High |
| Gallup exit experience | Gallup page + methodology | Verified n=716, ±5pp, Nov 2023, 24% vs 4% | US voluntary leavers only | High |
| Recruit alumni survey | Recruit press release | Verified n=2,761, March 2023, 12.3%/55.5% | Japan only; HR respondent | Medium-High |
| ICO data minimisation/retention | ICO guidance (search-indexed primary text; direct fetch blocked) | Verified wording and requirements | Direct page returned 403; check live page before external publication | High (text) / Medium (access) |
| Article 29 WP consent/monitoring | WP249 PDF (downloaded) | Verified paragraphs 141–143, 171, 188 | Opinion is 2017; EDPB jurisprudence evolves | High |
| EU AI Act Annex III(4) | EU AI Act Service Desk page | Verified employment high-risk categories | Implementation/standards still evolving | High |
| NYC LL144 | DCWP page/FAQ | Verified bias audit, notice, effective/enforcement dates | Local law; enforcement varies | High |
| CSRD/ESRS S1 revision | EUR-Lex 2026/1563 + secondary comparison | Verified regulation exists, in force Nov 2026, 16 disclosures, FY2027 timeline | Full annex not line-by-line reviewed; simplified ESRS still new | Medium |
| SEC human capital disclosure | Federal Register final rule | Verified Oct 8 2020, Item 101(c), materiality-based | No prescriptive metrics | High |
| ISO 30414:2025 | ISO/TC 260 news page | Verified second edition Aug 24 2025 and scope expansion | Full standard paywalled; 11 areas/14 metrics from official summary | Medium |
| NIST frameworks | NIST FAQ/PDF | Verified Privacy Framework 1.0 Jan 2020 five functions; AI RMF 1.0 Jan 2023 four functions | Voluntary frameworks | High |
| HR Open Standards versions/scope | HR Open Standards standards page | Verified 4.5 final Feb 5 2026, 4.6 candidate Oct 9 2026, LER-RS/HR master data/org chart/competency areas | Not all schemas inspected | High |
| ESCO/O*NET | ESCO page / O*NET database | Verified ESCO 2,942 occupations mapped to ISCO-08, 28 languages; O*NET v31.1 | O*NET version/date not re-verified in detail | High (ESCO) / Medium (O*NET) |
| South Staffordshire procurement requirements | Find a Tender notice attachment (search-indexed) | Verified 721 employees, 5 campuses, requirements list | PDF download failed; single example | Medium |
| Wikidata notable-people bias/errors | Scientific Data 2022 | Verified 2.29M, 1/43,000, Anglo-Saxon bias, ~1% lower-notability errors | Dataset not workforce-specific | High |
| Wikidata HRM workshop paper | CEUR-WS Vol 4108 paper 8 | Verified authors, workshop, Nov 2025, >118M entities/2.3B edits | Workshop paper, not peer-reviewed journal | Medium |
| BetrVG/Works Council Directive | German law/EUR-Lex | Verified co-determination and information/consultation rights | National implementation differs | High |
| Repo CQ1–CQ5 untouched; synthetic layer and deferred auth | `SPEC-queries.md`, `SPEC-data-pipeline.md`, `SPEC-web-app.md`, `docs/ontology.md` | Verified exact semantics, synthetic list, deferred auth/real-data trigger | No changes made to repo code/specs | High |

**Verification status:** No material claim in this brief rests on an unverified vendor statistic alone. Where evidence is weak or access-limited, it is labelled. Before using this brief externally, re-open the ICO page, South Staffordshire attachment, ISO summary, and live regulatory pages to confirm they have not changed.

---

## 12. Sources

**Professional bodies, surveys, and practitioner research**

1. SHRM, *Understanding HR Technology and the Value for Business Transformation*, 2026-07-09. https://www.shrm.org/topics-tools/workplace/understanding-hr-technology-value-business-transformation
2. SHRM, *The Use of People Analytics in Human Resources*, 2023. https://www.shrm.org/content/dam/en/shrm/research/use-of-people-analytics-in-hr.pdf ; press release: https://www.shrm.org/about/press-room/shrm-research-hr-professionals-seek-responsible-use-people-analytics-ai
3. SHRM, *Making Better Tech Decisions: How HR Can Avoid Buyer's Remorse*, 2026-06-22. https://www.shrm.org/topics-tools/news/making-better-tech-decisions-how-hr-can-avoid-buyers-remorse
4. CIPD, *Effective workforce reporting: Improving people data for business leaders*, 2023. https://www.cipd.org/en/knowledge/reports/improving-people-data
5. CIPD, *Resourcing and talent planning report 2024*, 2024. https://www.cipd.org/uk/knowledge/reports/resourcing-surveys/ ; PDF: https://www.cipd.org/globalassets/media/knowledge/knowledge-hub/reports/2024-pdfs/8662-resource-and-talent-planning-2024-report-web.pdf
6. CIPD, *People Profession 2022: UK and Ireland survey report*, 2022. https://www.cipd.org/globalassets/media/comms/news/asa1people-profession-uk-ireland-2022-report_tcm18-111972.pdf
7. CIPD, *Learning at work 2023 survey report*, 2023. https://www.cipd.org/globalassets/media/knowledge/knowledge-hub/reports/2023-pdfs/2023-learning-at-work-survey-report-8378.pdf
8. Sapient Insights Group, *25th Annual HR Systems Survey White Paper*, 2022–2023. https://sapientinsights.com/downloads/25th-annual-hr-systems-survey-white-paper
9. ISG, *2023 Survey on Industry Trends in HR Technology and Service Delivery*, 2023. https://isg-one.com/hubfs/2023-hr-tech-survey.pdf?hsLang=en
10. ScottMadden/APQC, *2023 HR Shared Services Benchmarking Study Highlights*, 2024. https://www.scottmadden.com/content/uploads/2022/01/ScottMadden-2023-HRSS-Benchmark-Highlights-1.pdf
11. SHRM, *Data Watch: Succession Planning*, 2024-02-22. https://www.shrm.org/executive-network/insights/people-strategy/data-watch-succession-planning
12. SHRM, *2024 Talent Trends*, 2024. https://www.shrm.org/content/dam/en/shrm/research/2024-talent-trends-research-overall-findings.pdf?mod=article_inline
13. SHRM, *State of the Workplace 2023–2024*, 2024. https://www.shrm.org/content/dam/en/shrm/research/2023-2024-State-of-the-Workplace-Report.pdf
14. WTW, *2024 Pay Transparency Survey* press releases, 2024-09-18. https://www.wtwco.com/en-us/news/2024/09/global-regulatory-requirements-prompting-north-american-companies-to-comply-with-pay-transparency ; https://www.wtwco.com/en-gb/news/2024/09/regulatory-requirements-and-changing-expectations-prompt-employers-to-increase-pay
15. Indeed Hiring Lab, *Salary Transparency: Growth Slows, but Momentum Continues*, 2024-10-23. https://www.hiringlab.org/2024/10/23/salary-transparency-growth-slows-but-momentum-continues
16. Gallup, *Enhancing the Employee Exit Experience Is Worth It*, 2024-07-15. https://www.gallup.com/workplace/646937/enhancing-employee-exit-experience-worth.aspx
17. Recruit, *企業の人材マネジメントに関する調査2023 アルムナイ編*, 2023-09-20. https://www.recruit.co.jp/newsroom/pressrelease/2023/0920_12625.html
18. Deloitte, *The skills-based organization: A new operating model for work and the workforce*, 2022-09-07. https://www.deloitte.com/global/en/insights/topics/talent/organizational-skill-based-hiring.html
19. Pew Research Center, *AI in Hiring and Evaluating Workers: What Americans Think*, 2023-04-20. https://www.pewresearch.org/internet/2023/04/20/ai-in-hiring-and-evaluating-workers-what-americans-think/ ; topline: https://www.pewresearch.org/internet/wp-content/uploads/sites/9/2023/04/PI_2023.04.20_AI-in-Hiring_TOPLINE.pdf
20. Horodyski, P. (2023). Applicants' perception of artificial intelligence in the recruitment process. *Computers in Human Behavior Reports*, 11, 100303. https://doi.org/10.1016/j.chbr.2023.100303
21. Sofi, M., Al-Fattal, A., & Fan, X. (2025). Understanding HRIS Adoption: A Psychosocial Perspective on Managerial Engagement and System Effectiveness. *Psychology International*, 7(3), 57. https://doi.org/10.3390/psycholint7030057
22. Tursunbayeva, A., et al. (2017). Human resource information systems in health care: a systematic evidence review. *JAMIA*, 24(3), 633–654. https://doi.org/10.1093/jamia/ocw141
23. Marler, J. H., & Boudreau, J. W. (2017). An evidence-based review of HR Analytics. *IJHRM*, 28(1), 3–26. https://doi.org/10.1080/09585192.2016.1244699
24. Angrave, D., et al. (2016). HR and analytics: why HR is set to fail the big data challenge. *HRM Journal*, 26(1), 1–11. https://doi.org/10.1111/1748-8583.12090
25. Zhou, Y., et al. (2022). e-HRM: A meta-analysis of the antecedents, consequences, and cross-national moderators. *HRM Review*. https://doi.org/10.1016/j.hrmr.2021.100862
26. Darari, F., et al. (2025). Exploring Wikidata as a Global-Scale Knowledge Graph for Human Resource Management. *CEUR-WS*, Vol. 4108, paper 8. https://ceur-ws.org/Vol-4108/paper8.pdf
27. *Scientific Data* (2022). A cross-verified database of notable people, 3500BC–2018AD. https://www.nature.com/articles/s41597-022-01369-4

**Regulation, regulator guidance, standards, and procurement**

28. ICO, *Collecting and keeping employment records* (updated 2025-02-05; page metadata 2026-06-16). https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/employment/employment-practices-and-data-protection-keeping-employment-records/collecting-and-keeping-employment-records/
29. Article 29 Data Protection Working Party, *Opinion 2/2017 on data processing at work* (WP 249), 2017-06-08. https://ec.europa.eu/newsroom/article29/redirection/document/45631
30. EU, *AI Act*, Annex III(4). https://ai-act-service-desk.ec.europa.eu/en/ai-act/annex-3
31. NYC Department of Consumer and Worker Protection, *Automated Employment Decision Tools*. https://www.nyc.gov/site/dca/about/automated-employment-decision-tools.page ; FAQ: https://www.nyc.gov/assets/dca/downloads/pdf/about/DCWP-AEDT-FAQ.pdf
32. EU, *Directive (EU) 2023/970* on pay transparency. https://eur-lex.europa.eu/eli/dir/2023/970/oj
33. EU, *Commission Delegated Regulation (EU) 2026/1563*, 2026-07-03. https://eur-lex.europa.eu/eli/reg_del/2026/1563/oj
34. US SEC, *Modernization of Regulation S-K Items 101, 103, and 105*, 2020-10-08. https://www.federalregister.gov/documents/2020/10/08/2020-19182/modernization-of-regulation-s-k-items-101-103-and-105
35. ISO/TC 260, *ISO 30414:2025 – Strengthening Human Capital Reporting and Disclosure*, 2025-08-24. https://committee.iso.org/sites/tc260/home/news/content-left-area/news-and-updates/iso-30414-2025-strengthening-hum.html
36. NIST, *Privacy Framework FAQ* (v1.0, 2020-01-16). https://www.nist.gov/privacy-framework/frequently-asked-questions
37. NIST, *AI Risk Management Framework (AI RMF 1.0)*, 2023-01. https://nvlpubs.nist.gov/nistpubs/AI/NIST.AI.100-1.pdf
38. HR Open Standards, *Standards* page (4.5 final 2026-02-05; 4.6 candidate 2026-10-09). https://www.hropenstandards.org/standards
39. ESCO, *Occupations 1.0.9*. https://esco.ec.europa.eu/en/node/469
40. O*NET, *Database* (v31.1). https://www.onetcenter.org/database.html
41. South Staffordshire College, *HR and Payroll Software Solution Specification*, Find a Tender, 2025-12-15. https://www.find-tender.service.gov.uk/Notice/Attachment/A-9221
42. German *Betriebsverfassungsgesetz* §87. https://www.gesetze-im-internet.de/betrvg/__87.html
43. EU, *Works Council Directive 2002/14/EC*. https://eur-lex.europa.eu/eli/dir/2002/14/oj

**Project documents**

44. [`specs/SPEC-queries.md`](../../specs/SPEC-queries.md)
45. [`specs/SPEC-data-pipeline.md`](../../specs/SPEC-data-pipeline.md)
46. [`specs/SPEC-web-app.md`](../../specs/SPEC-web-app.md)
47. [`specs/SPEC-shacl-validation.md`](../../specs/SPEC-shacl-validation.md)
48. [`docs/ontology.md`](../../docs/ontology.md)
49. [`docs/ai-usage-policy.md`](../../docs/ai-usage-policy.md)

**Additional sources cited in synthesis**

50. CIPD/Workday, *People analytics: Driving business performance with people data*, 2018. https://prod.cipd.org/en/knowledge/reports/people-data-driving-performance
51. Federal Reserve Bank of New York, Liberty Street Economics, *Do Employers Comply with Pay Transparency Requirements in Job Postings?*, 2025-10-02. https://libertystreeteconomics.newyorkfed.org/2025/10/do-employers-comply-with-pay-transparency-requirements-in-job-postings
52. Deloitte, *2025 Global Human Capital Trends* press release, 2025-03-24. https://www.deloitte.com/us/en/about/press-room/deloitte-report-aims-to-help-leaders-navigate-complex-workplace-tensions.html ; report page: https://www2.deloitte.com/us/en/insights/focus/human-capital-trends.html

---

## AI Usage

Generative AI (the OpenCode research/coding assistant) assisted with searching for sources, extracting and checking figures from downloaded documents, structuring this brief, drafting the synthesis and adversarial self-review, and maintaining the verification log. The research question and project constraints came from the team. All sources, numbers, and quotations should be checked by a human before external publication or use in a decision. The project team remains responsible for approving any follow-up spec, architecture, or code change.
