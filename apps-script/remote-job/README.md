# Remote job application backend

`remote-job.html` sends each application to this Google Apps Script web app (`Code.gs`). It is separate from the job application and seminar backends, so remote job applications go to their own Google Sheet.

It checks the name, Bangladeshi mobile number, HSC year, latest institution, grade, iPhone model (12 to 18), weekly hours (2 to 75), address and consent. Then it:

- rejects a second application with the same phone number (`DUPLICATE`)
- adds one row to a **Remote Job Applications** tab and returns a Reference ID such as `RJ-251111-7K3Q`

## One-time setup

1. Create a new Google Sheet for remote job applications.
2. **Extensions → Apps Script**. Delete everything in `Code.gs` and paste in this folder's `Code.gs`. Save.
3. Choose **`setup`** in the function dropdown and click **Run**. Approve the permission prompt.
   This creates the `Remote Job Applications` tab with its headers.
4. **Deploy → New deployment** → gear icon → **Web app**: *Execute as* **Me**, *Who has access* **Anyone**. Copy the **Web app URL** (ends in `/exec`).
5. In `remote-job.html`, replace `PASTE_YOUR_WEB_APP_URL_HERE` with that URL, then commit and push.

Test it: open the URL from step 4 in a browser. It should show `{"ok":true,"service":"opearl-remote-job"}`.

After editing `Code.gs`, use **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy** to keep the same URL.
