# For the maintainer

## Switch on the protection (once)

1. **Main branch.** Open [Settings, Rules, Rulesets](https://github.com/BENEDICT9845/kit-campus-walk/settings/rules), choose **New ruleset**, then **Import a ruleset**, pick [protect-main.json](protect-main.json) and press **Create**.
   After that, a change reaches `main` only through a pull request with your approval and a green "All checks". Nobody can delete `main` or rewrite its history. You, as the owner of the repository, may still push directly.
2. **Tests of strangers.** Open [Settings, Actions, General](https://github.com/BENEDICT9845/kit-campus-walk/settings/actions). Under "Approval for running fork pull request workflows from contributors" choose **Require approval for all external contributors** and save. Under "Workflow permissions" keep **Read repository contents and packages permissions**.

## Look at a pull request

1. **Files changed.** Does it do what it says, and nothing else? Look closely at changes in `.github/`, `tools/`, `test/`, `site/vendor/` and at any new web address.
2. If GitHub asks to approve the test run, do it after step 1.
3. "All checks" is green. The pictures of the test run are at the bottom of its page, under "Artifacts".
4. The source is named, and it is not Google Maps, Street View or KIT's website.
5. Approve, then **Squash and merge**.

A merge does not change the website. https://kit-walk.netlify.app is updated by hand, from `site/` and `netlify.toml`, after trying the new version on a phone. Run `python3 tools/pages.py` and commit the result first, so that the list of buildings and the sitemap are up to date. The tests have no passwords or keys, so a pull request cannot reach the website.

## Photos and videos in issues

Check that no faces and number plates can be recognised and that both boxes are ticked. If not, delete the picture from the issue and ask for another.
