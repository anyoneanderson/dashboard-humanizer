# Pattern Index: 33 Patterns (12 Screen Archetypes and 21 Section Blocks)

This index lets the agent building a mock pick parts in two tiers. First choose one screen archetype that matches the main region of the screen (tier 1), then add only the section blocks the screen actually needs (tier 2).
Every file is a standalone HTML page with a `/* TOKENS:BEGIN … */` to `/* TOKENS:END */` region, and passes `dashboard-humanizer-check.mjs` with FAIL 0 / WARN 0 under all 11 token sets.

## 1. How to Use the Two Tiers

1. Write down what the screen is for in one sentence, from the user's point of view.
2. Pick the one archetype in section 2 whose main region serves that sentence. Copy the whole file as the starting point.
3. List the states and actions the sentence still needs (empty list, loading, confirmation before deleting, bulk actions and so on), and look them up in section 3.
4. Copy a block from the `<!-- BLOCK:Bxx:slug:BEGIN -->` line through the `<!-- BLOCK:Bxx:slug:END -->` line, together with the CSS rules in the same file whose selectors that markup uses. Paste it where the archetype has the matching region.
5. Do not add a block "just in case". A block that does not serve the sentence from step 1 stays out.

## 2. Tier 1: Screen Archetypes (`references/archetypes/`)

| File | Main region | Use when | Do not use when |
| --- | --- | --- | --- |
| `01-table-list.html` | Count tabs, search and filter toolbar, dense data table | The user scans, filters and acts on many records | Only one record is inspected at a time |
| `02-master-detail.html` | Master list on the left, detail inspector divided by hairlines on the right | The user moves through records and checks each one next to the list | The detail needs a full page with tabs and child tables (use `06`) |
| `03-stream-progress.html` | Live job progress bar and dark monospace log stream | Developers or operators follow a build, diagnosis or job run | The users are non-engineer business staff running a batch (use `08`) |
| `04-single-form-drawer.html` | Single-column settings form with a sticky save bar, and a right slide-over drawer | Creating or editing one record, or editing settings | The form needs several ordered steps (use `08` or block `B16`) |
| `05-minimal-auth.html` | Centered 380px sign-in card without split marketing panels, with bordered provider buttons and no legal footer | B2B or internal sign-in and account entry | A public marketing landing page |
| `06-entity-detail.html` | Breadcrumb, action header, tabs, `<dl>` definition grid and related child table | One record has enough attributes and child records to deserve its own page | A quick look at a record from a list (use `02`) |
| `07-analytics-report.html` | Period toolbar, two-row metric header on the chart, main trend chart, breakdown table with a `<tfoot>` total | Numbers and trends over a period are the main content | The user mainly acts on individual records (use `01`) |
| `08-batch-import-wizard.html` | Three-step import on a light surface: upload, validation with error rows and bordered include/exclude buttons, completion | Business staff import or issue records in bulk without a terminal | Developers follow raw job output (use `03`) |
| `09-kanban-board.html` | Four status lanes divided by 1px vertical rules, compact cards and a detail drawer | Work items move through a small number of status stages | Records need sorting and filtering by many columns (use `01`) |
| `10-permission-matrix.html` | Feature-by-role checkbox matrix with one-line labels, `?` tooltips for risk notes and an unsaved-changes bar | Admins decide which role can use which feature | Assigning roles to individual members (use block `B17`) |
| `11-calendar-schedule.html` | Date navigation and a resource-by-time-slot schedule grid | Booking rooms, staff or equipment by time slot | The date is only one attribute of a list (use `01`) |
| `12-ai-assistant-chat.html` | Three columns: sidebar, thread list and chat pane with grounded answers (source chips, compact 1px tables, bordered follow-up buttons) and a pinned `<textarea>` composer with file attachment (button, drop, removable chips) and a scope picker | Staff ask questions about business data or attached files in a conversation and need answers tied to records | An assistant that supports another screen from the side (use block `B20`) |

## 3. Tier 2: Section Blocks (`references/blocks/`)

Each block sits between `<!-- BLOCK:Bxx:slug:BEGIN -->` and `<!-- BLOCK:Bxx:slug:END -->` markers.

### 3.1 States and Feedback (`states-and-feedback.html`)

| ID | Slug | Content | Use when |
| --- | --- | --- | --- |
| `B01` | `empty-initial` | Empty state for zero records: icon, one factual heading, one primary button that creates the first record | A list has never had data |
| `B02` | `empty-filtered` | Empty state for zero search or filter matches, with a button that clears the filters; does not repeat the visible filter chips | A search or filter returns nothing |
| `B03` | `inline-banner` | Inline notice or limit banner with a 1px border, pale background, icon, one line and an action; no thick side stripe | A limit, deadline or warning applies to the current view |
| `B04` | `confirm-dialog` | Confirmation `<dialog>` for a destructive action: one line on the irreversible effect, cancel and danger buttons | Deleting, revoking or sending something that cannot be undone |
| `B05` | `skeleton-rows` | Quiet pulsing skeleton of five table rows instead of a central spinner | A table is loading |
| `B06` | `partial-error-retry` | Partial load failure with one line on the reason and a reload button | One region failed while the rest of the screen loaded |
| `B07` | `action-toast` | Completion toast with `role="status"` and an undo button | Confirming an action that can still be undone |

### 3.2 Data and Actions (`data-and-actions.html`)

| ID | Slug | Content | Use when |
| --- | --- | --- | --- |
| `B08` | `bulk-action-bar` | Bulk action bar shown while rows are selected: selection count, bulk approve, CSV export, clear selection | The user acts on several table rows at once |
| `B09` | `filter-popover` | Compact filter popover for period, status and assignee, with apply and clear | The table needs more filters than fit in the toolbar |
| `B10` | `inline-summary-strip` | Metric header: each figure as a 12px label over a 20–24px `tabular-nums` value, divided by 1px vertical rules | Screen-level primary summary metrics at the top of an analytics, report or overview view (do not duplicate the same figure in `B21`) |
| `B11` | `audit-timeline` | Audit timeline: vertical line, dots, `tabular-nums` dates, actor and change, no small cards | Showing who changed what and when |
| `B12` | `code-markdown-preview` | Code, setting value or Markdown preview with a file name header, copy and save buttons, and a monospace `<pre>` body | Showing generated text, config or code the user copies |
| `B13` | `command-palette-dialog` | Keyboard search `<dialog>` that jumps to screens and records | A product with many screens or record types |
| `B21` | `table-total-footer` | Table `<tfoot>` total row with the summed currency/amount column placed at the right edge and a right-aligned label in the immediately preceding `colspan` cell | Secondary sum scoped to one child or line-item table when a full top strip (`B10`) would over-weight it |

### 3.3 Forms and Settings (`forms-and-settings.html`)

| ID | Slug | Content | Use when |
| --- | --- | --- | --- |
| `B14` | `file-dropzone` | File drop and select area with accepted formats and size limit in one line | Uploading CSV or other files |
| `B15` | `api-key-row-list` | Multi-column table of API keys and webhooks: name, masked identifier, created, last used, status, copy and revoke buttons | Managing keys, tokens or webhook endpoints |
| `B16` | `slim-step-header` | One-line numbered step header without large boxes | A form split into a few ordered steps |
| `B17` | `member-role-list` | Invite row (email input, role `<select>`, invite button) and existing member rows | Inviting members and assigning roles |
| `B18` | `danger-zone-section` | Danger section separated by a top rule: action name and irreversible condition on the left, delete or revoke button on the right | Deleting a workspace, revoking access and similar actions |
| `B19` | `demo-controls-panel` | Standard collapsible mock control panel fixed at the bottom right (`<details id="demo-controls" data-demo-controls>`) | Every mock that needs state switching, error reproduction or screen jumps |
| `B20` | `ai-chat-panel` | 380px right-docked assistant panel: header with a context chip and an icon-only close button, one grounded answer with a source chip and a two-column table, text follow-up buttons, and a `<textarea>` composer with file attachment | Adding a data assistant next to an existing list or detail screen |

## 4. Common Combinations

| Screen | Archetype | Blocks |
| --- | --- | --- |
| Expense approval list | `01-table-list.html` | `B08`, `B09`, `B02`, `B04`, `B07` |
| Customer detail page | `06-entity-detail.html` | `B21`, `B11`, `B18`, `B04` |
| Monthly revenue report | `07-analytics-report.html` | `B10`, `B05`, `B06` |
| Bulk employee import | `08-batch-import-wizard.html` | `B14`, `B16`, `B03` |
| Organization settings | `04-single-form-drawer.html` | `B17`, `B15`, `B18`, `B04` |
| Role permission settings | `10-permission-matrix.html` | `B04`, `B07` |
| Data assistant for billing | `12-ai-assistant-chat.html` | `B05`, `B06` |
| Invoice list with an assistant panel | `01-table-list.html` | `B20`, `B08` |

Add `B19` to any of these when the mock needs state switching or screen jumps.
