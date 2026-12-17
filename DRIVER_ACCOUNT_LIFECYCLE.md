# Driver account lifecycle

1. As an administrator, add a staff login with the Driver role in **Settings → Team**. Select the driver's primary branch if a manager will manage the association. Leave **Create an invitation link** selected to let the driver set their password. Share the link directly. It expires after 24 hours and can be used once.
2. Open **Logistics → Drivers** and choose **Account & vehicle** on the existing profile. Select the staff login and, if available, a vehicle. The staff and profile email addresses can differ.
3. Assign shipments to the driver profile. The shipment can have its own assigned vehicle. The driver dashboard separately shows the standing vehicle selection.
4. On staff sign-in, the driver goes directly to **Driver Portal**. Unlinked accounts see the linking instruction. Linked accounts see their assigned vehicle and shipments, or an empty state.
5. To revoke portal access, remove the account link, change the account role or deactivate the account. The driver API checks the current linked account and active role each time.

Admins can link tenant accounts. Managers can link accounts in their own primary branch after activation. The broader fleet directory remains tenant-scoped and vehicles currently have no branch ownership field. Manager provisioning, invitation delivery by email and replacement links for expired driver invitations through the UI are still open. Existing profiles require explicit linking.
