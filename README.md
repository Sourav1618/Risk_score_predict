# Supplier Risk Score

Simple static website (HTML + CSS + JavaScript). No server needed.

## Files (all in one folder)
- `index.html` - the page
- `style.css`  - light design (white, black and teal)
- `app.js`     - the risk model and the page logic

## Two options
1. **One year** - enter the 6 values, get the risk score (0-100) and band.
2. **Multiple years** - enter 2 or more years:
   - High in **all** years -> **Batch check**
   - High in **2 or more** years (not all) -> **Sample check**
   - otherwise -> the risk category (High 1 year, Persistent Medium, Occasional Medium, Low)

## Put it on GitHub
1. Create a repository and upload these files to the main folder (root).
2. Settings -> Pages -> Source: "Deploy from a branch" -> branch `main`, folder `/ (root)`.
3. Open the link GitHub shows after a minute.

To test locally just double-click `index.html`.
