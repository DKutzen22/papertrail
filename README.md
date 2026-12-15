# Papertrail — Résumé as Code

A reproducible Résumé and CV engine built with [Quarto](https://quarto.org/) and rendered to PDF with [Typst](https://typst.app/), paired with an optional Cloudflare R2 + Worker publishing pipeline for live PDFs, immutable snapshots, and a `/history` index.

The sample persona (**Jordan Avery**) is stored in `.yml` files under `data/`, making it easy to maintain in Git, tailor for different applications, and regenerate without manually editing a PDF.

## Quick Start & Customization

1. **Edit your identity:** Update `title`, `email`, `github`, and `linkedin` in `_quarto.yml`, and set `output-file` in `01-cv.qmd` and `02-resume.qmd` (plus the download filenames in `worker/src/index.ts` and `.github/workflows/publish-documents.yml` if using the Worker).
2. **Replace sample persona data:** Edit the YAML files in `data/` (`education.yml`, `experience.yml`, `publications.yml`, `presentations.yml`, `projects.yml`, `skills.yml`, `leadership.yml`, `awards.yml`).
3. **Render locally:** Run `quarto render` to clear/regenerate `output/` PDFs (`output/Jordan_Avery-CV.pdf` and `output/Jordan_Avery-Resume.pdf` by default).
4. **Deploy (optional):** Configure `worker/wrangler.toml` (`name`, `bucket_name`, and optional custom domain route `cv.example.com`), add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets, and push to `main` (or trigger **Publish CV and resume** manually).

## Requirements

Install Quarto:

- [Quarto installation instructions](https://quarto.org/docs/get-started/)

Quarto includes support for rendering Typst-based PDF documents. No full LaTeX installation is required.

To verify your installation:

```bash
quarto check
```

## Project Structure

```text
.
├── _quarto.yml                 # Project-level Quarto configuration       
├── 00-formatters.typ           # Typst file that defines formatting functions
├── 01-cv.qmd                   # CV master document (multi-page, comprehensive)
├── 02-resume.qmd               # Resume master document (1-page, focused)
├── data/                       # Modular .yml files with all relevant info
│   ├── awards.yml
│   ├── education.yml
│   ├── experience.yml
│   ├── leadership.yml
│   ├── presentations.yml        
│   ├── projects.yml
│   ├── publications.yml
│   └── skills.yml 
├── README.md                   # Project documentation
├── worker/                     # Optional Cloudflare Worker for R2 snapshot hosting
└── output/                     # Rendered PDFs
    ├── Jordan_Avery-Resume.pdf
    └── Jordan_Avery-CV.pdf
```

## Configuration

### Candidate Details & Contact Information

Project-wide identity and contact links are configured in `_quarto.yml`:

```yaml
title: "Jordan Avery"
format:
  typst:
    papersize: us-letter
    linkcolor: "#1F4E79"

config:
  data-dir: "data"
  email: "jordan@example.com"
  github: "jordan-avery-example"
  linkedin: "jordan-avery-example"
```

- `title` sets the header name displayed at the top of both the CV and résumé.
- `config.email`, `config.github`, and `config.linkedin` are used by `#render-contact()` in `00-formatters.typ` to build the hyperlinked contact row.

### Change the Output File Name

Edit the YAML front matter at the top of `01-cv.qmd` or `02-resume.qmd`:

```yaml
---
output-file: "Jordan_Avery-Resume"
---
```

- `output-file` controls the generated PDF filename.

For example:

```yaml
output-file: "Jordan_Avery-Systems-Resume"
```

will generate:

```text
output/Jordan_Avery-Systems-Resume.pdf
```

### Use Markdown in Display Fields

The shared `prep()` function converts fields selected through `markdown-fields` into Typst content.

For example, when `title` and `details` are converted:

```yaml
- title: "[HelixFlow — Viral Genome Annotation Engine](https://github.com/jordan-avery-example/helixflow)"
  details:
    - "Modular Snakemake and Apptainer workflow for automated viral assembly QC, ORF prediction, and normalized SQLite export."
  show_in: [resume, cv]
```

will generate:

> ***[HelixFlow — Viral Genome Annotation Engine](https://github.com/jordan-avery-example/helixflow)***
> - Modular Snakemake and Apptainer workflow for automated viral assembly QC, ORF prediction, and normalized SQLite export.

All display fields except `show_in` are converted by default.

Supported formatting includes Markdown emphasis and links:

```text
*italic*
**bold**
[link text](https://example.com)
```

### Quote YAML Text Safely

As a project convention, quote single-line display text:

```yaml
organization: "Kestrel Microbial Systems Lab, Cascadia Institute of Technology"
```

For Markdown links, quote the whole value:

```yaml
title: "[HelixFlow — Viral Genome Annotation Engine](https://github.com/jordan-avery-example/helixflow)"
```

For longer text, use a folded block:

```yaml
details:
  - >-
    Modular Snakemake and Apptainer workflow for automated viral
    assembly QC, ORF prediction, and normalized SQLite export.
```

Keep actual numbers and booleans unquoted when their data types matter:

```yaml
order: 1
enabled: true
```

## Formatting Functions

`00-formatters.typ` contains reusable helpers for preparing and rendering content:

- `#render-contact()`: Renders email, GitHub, and LinkedIn links.
- `#render-experiences()`: Renders education, work experience, projects, or leadership entries.
- `#render-research()`: Renders publications, preprints, and presentations.
- `#render-skills()`: Renders categorized skill lists.
- `#render-awards()`: Renders honors and awards.

The shared preparation workflow:

1. Loads a YAML file from `data-dir`.
2. Filters entries by document target (`"resume"` vs `"cv"`).
3. Converts selected Markdown fields to Typst content.
4. Returns the section heading and prepared entries.

A section can be rendered from a raw Typst block in a `.qmd` document:

```{=typst}
#import "00-formatters.typ": *

#let data-dir = "data"
#let doc = "cv"

#render-experiences(
  title: "Education",
  path: data-dir + "/education.yml",
  target: doc,
)
```

Use `"resume"` as the target in the résumé document.

### Select Which Documents Include an Entry

Use `show_in` to control whether an entry appears in the résumé, CV, or both:

```yaml
show_in: [resume, cv]
```

CV only:

```yaml
show_in: [cv]
```

Résumé only:

```yaml
show_in: [resume]
```

The shared `prep()` function filters entries using the target supplied by the document. Entries without `show_in` default to CV-only inclusion.

## Render Documents

From the project directory, run:

```bash
# Render both Resume and CV
quarto render

# Or render individually:
quarto render 01-cv.qmd --to typst
quarto render 02-resume.qmd --to typst
```

The rendered PDFs are saved to:

```text
output/Jordan_Avery-Resume.pdf
output/Jordan_Avery-CV.pdf
```

The output directory is configured under `project.output-dir` in `_quarto.yml`.

## Publishing & Snapshot History (Cloudflare R2 + Worker)

Pushes to `main` (touching `data/**`, `*.qmd`, `*.typ`, `_quarto.yml`, or `worker/**`) and manual `workflow_dispatch` runs render both PDFs and publish them to Cloudflare R2 (`papertrail-snapshots`), served by the Worker in `worker/`.

### Endpoints

- `/` or `/cv` — Live CV (`latest/cv.pdf`, `max-age=300`)
- `/resume` — Live Resume (`latest/resume.pdf`, `max-age=300`)
- `/history` — Monospace HTML index of all snapshots (`?format=json` for JSON, `max-age=60`)
- `/<slug>` — Immutable snapshot PDF (`snapshots/<slug>.pdf`, `max-age=31536000, immutable`; `.pdf` suffix optional)

When triggering the workflow manually via **Actions → Publish CV and resume → Run workflow**, you can provide an optional `snapshot_title` prefix (e.g. `acme-corp`) to generate `<safe_title>-cv_<yy-mm-dd_HHMM>` and `<safe_title>-resume_<yy-mm-dd_HHMM>` alongside the live aliases.

### One-Time R2 & Worker Setup

1. Update `worker/wrangler.toml` (`name = "papertrail-demo"`, `bucket_name`, and optional `[[routes]]` custom domain such as `cv.example.com`), then create the R2 bucket and deploy:

   ```bash
   cd worker
   npm install
   npx wrangler@4 r2 bucket create papertrail-snapshots
   npm run typecheck
   npm run deploy
   ```

2. In GitHub repository **Settings → Secrets and variables → Actions**:
   - **Secrets:** `CLOUDFLARE_API_TOKEN` (with **Workers Scripts: Edit**, **Workers Routes: Edit**, and **Workers R2 Storage: Edit**) and `CLOUDFLARE_ACCOUNT_ID`
   - **Variable (optional):** `SITE_URL` (defaults to `https://cv.example.com` in workflow summaries)
