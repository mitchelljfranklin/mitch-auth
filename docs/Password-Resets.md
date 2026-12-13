# Password Resets

Password Reset requests are managed from the admin Password Resets page. From there you can create a new Password Reset request for a user by searching in the top bar. You can also see existing Password Reset requests. For each, you can Copy the reset link, Send the Password Reset email to the user, or delete the request.

> [!NOTE]
> Users should be able to request their own Password Resets from the Login page, but may need an admin to send them the reset link if their email address is not set or the email did not send.

Self-service requests never reveal whether an account exists: the Forgot Password page shows the same confirmation for known and unknown usernames, and the API does not report whether the email was sent. Accounts synced from an external LDAP directory are acknowledged without a reset link being created, because their password is managed in the directory.

<p align=center>
<img width="336" alt="image" src="/public/screenshots/admin-password-resets.png" />
</p>
