CREATE POLICY tiket_org_verification_respond
ON public."OrganizationVerification"
FOR UPDATE TO tiket_app
USING (
  status = 'MORE_INFO_REQUESTED'
  AND tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN'])
)
WITH CHECK (
  status = 'PENDING'
  AND tiket_security.has_org_role("organizationId", ARRAY['CHURCH_ADMIN'])
);
