# Mesh mapping evidence (gate G3, 16 Dec 2026)

Question: TRIBE v2 predictions shape (T, 20484) on fsaverage5 — what vertex order?

Evidence from official source facebookresearch/tribev2, tribev2/plotting/base.py, get_stat_map():
- `left = data[:len(data)//2]`, `right = data[len(data)//2:]` — first half left hemisphere, second half right.
- Mesh geometry loaded via nilearn load_fsaverage / cached_fetch_surf_fsaverage, hemispheres ("left","right").
- fsaverage5 = 10242 vertices per hemisphere, 20484 total — matches our proof run shape (53, 20484).

Conclusion: vertex order lh (0-10241) then rh (10242-20483), each in nilearn fsaverage5 vertex order. Our exported asset (frontend/public/mesh/, B2) uses the same convention, so predictions row i maps directly onto mesh vertices 0..20483.

Limits: order confirmed from official plotting code, not from model card text; within-hemisphere order assumed identical between tribev2 training pipeline and nilearn fsaverage5 (both derive from FreeSurfer fsaverage5). UI/report state this assumption. No anatomical/functional labels are claimed.
