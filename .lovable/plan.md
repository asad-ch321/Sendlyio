## Plan: Drive backup (one-time)

App me koi code change nahi. Sirf ye 3 steps:

1. **Google Drive connector link karna**
   - `standard_connectors--connect` with `connector_id: google_drive` — aap ko popup milega apne Google account select karne ka. (Ye aap ka personal Drive hai, app users ka nahi.)

2. **Sendlyio folder banana Drive me**
   - Gateway API se `Sendlyio Backups` naam ka folder create karunga (agar pehle se nahi hai).

3. **Zip upload karna**
   - `/mnt/documents/sendlyio-linkedin-pack.zip` ko us folder me multipart upload karunga.
   - Upload hone ke baad aap ko shareable Drive link de dunga.

### Confirm karein
- Zip file abhi `/mnt/documents/sendlyio-linkedin-pack.zip` pe maujood honi chahiye (pichli generation se). Agar nahi mili to pehle regenerate karna paregi — main check karke bata dunga.
- Folder name `Sendlyio Backups` theek hai ya koi aur chahiye?
