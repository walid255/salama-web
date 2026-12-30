// Shared by the contact form (browser) and functions/api/contact.js (server),
// so both always agree on which category is a side-effect report.
export const SAFETY_INQUIRY_TYPE = 'Pharmacovigilance / Adverse Event Notice';

export const INQUIRY_TYPES = [
  'Institutional Supply & MSD Procurement',
  'Request Product Dossier & Certificate of Analysis (CoA)',
  'Hospital Account Opening',
  'Medical Representative Visit Request',
  SAFETY_INQUIRY_TYPE
];

export const CADRES = [
  'Consultant Physician / Medical Doctor',
  'Chief Pharmacist / Pharmacist in Charge',
  'Hospital Procurement Officer',
  'MSD Zonal Coordinator',
  'Community Pharmacy Director',
  'Clinical Researcher / Other'
];
