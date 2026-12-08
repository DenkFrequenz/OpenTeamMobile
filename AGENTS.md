# Interface and contribution guidelines

These rules apply throughout the app.

* Leave visible space between the header, action toolbar, sections, cards and form groups. Use shared rules in `src/layout.css`. Aim for 24 px between independent sections, 16 to 20 px within forms and 12 px between a section title and its card.
* Put optional explanations behind a question mark button. Open a small overlay above the current view and support closing with X, an outside tap, Escape and Android Back. Opening help must not shift the underlying layout.
* Keep field labels, actual status, errors, search results and information required for a confirmation immediately understandable. Do not remove user data or substantive privacy content as decoration.
* Use symmetric padding, centered icons and compact centered action groups. Dividers must not touch text or icons. Place search bars consistently at the bottom. Avoid duplicate controls in the same view.
* Give titles their own centered area with help and navigation in the side columns. Do not break words arbitrarily. Keep short related values together and present version and compatibility details as structured information.
* Keep the same structure across all themes. Check light and dark themes, narrow screens, large text and landscape. For help overlays, also verify unchanged element positions, focus return and dismissal.
* Use English for repository documentation and contribution templates. Avoid hyphens and dash punctuation in authored prose and visible titles. Retain required code syntax, identifiers, links and original license wording.
