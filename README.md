# Groundwork: What Is Being Built in My Neighborhood? (Ann Arbor)

A UT 330 project by Kaisha Handa & Lana Smith.
Live site: https://lanasmit-pixel.github.io/Final-Project-/

## How to add or update a project
1. Open the team Google Sheet ("What is being built in my neighborhood", **Projects** tab).
2. Add a row or edit one. Use the dropdowns for **zone**, **type** and **status**.
3. Reload the website. That's it: the map reads the Sheet live.

The Sheet must stay shared as **Anyone with the link → Viewer**, or the site falls back to the saved copy in `developments.json`.

### Column tips
- **lat / lng**: In Google Maps, right-click the site and click the numbers at the top to copy them (first number = lat, second = lng).
- **timeline**: `date | what happened; date | what happened`
- **sources**: `Title | https://link; Title | https://link`
- **photo_url / rendering_url**: a link to an image. Your own photos work best: upload them to a `photos/` folder in this repo and enter `photos/your-file.jpg`. Credit anything you didn't take in **photo_credit**.
- **plain_name** (optional new column): a plain-English headline for the project, like "New apartments on South State". The official name is shown underneath.
- **outside_city / university_project**: `yes` or `no`. These add the "Outside Ann Arbor" and "U-M project" badges.
- **Luxury apartments** is used only when the developer or news coverage describes a project as luxury or high-end.

## Files
- `index.html`: page layout
- `style.css`: colors and design
- `app.js`: map, filters, guided tour, Google Maps / Street View / Earth links
- `developments.json` / `developments.csv`: saved backup of the project data

Add `?notour` to the end of the address to skip the intro tour.
