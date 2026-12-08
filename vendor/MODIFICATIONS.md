# Source provenance and modifications

## OpenTeam

The OpenTeam sources come from version 0.0.20, commit `3c7cb2297e6175a49c2aa725030422b1d316f7d9`, under GNU GPL version 3 only.

The client core, contracts and rendering logic support this independent Android interface. The web provider contracts also include Tavily support implemented in the server extensions. Other server modifications are documented separately in [the extension guide](../server-extension/README.md) and applied by its script.

## noVNC

The noVNC sources are based on version 1.6.0 under MPL 2.0 and the included component licenses.

The video decoder capability probe has a timeout and tolerates failure so that missing or unresponsive WebCodecs support cannot block startup or the computer view. The app loads the computer view on demand. Original license texts and author attribution are preserved.

This source distribution does not imply an official Android release by either upstream project.
