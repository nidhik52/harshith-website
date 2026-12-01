#!/usr/bin/env bash
# One-time setup, run in Google Cloud Shell (signed in to the project owner's
# account): lets the GitHub deploy workflows deploy to Firebase WITHOUT any
# stored key (Workload Identity Federation). Trusted: the main branch of the
# repositories in REPOS only – the main repository (deploy.yml) and the fork
# (deploy-from-fork.yml). Safe to re-run.
set -euo pipefail
PROJECT="${PROJECT:-harshith-nidhi-wedding}"
REPOS="${REPOS:-rpdeeksh/harshith-website nidhik52/harshith-website}"
SA_NAME="github-deployer"
SA="$SA_NAME@$PROJECT.iam.gserviceaccount.com"
NUMBER=$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')

gcloud services enable iamcredentials.googleapis.com sts.googleapis.com --project "$PROJECT"

gcloud iam service-accounts describe "$SA" --project "$PROJECT" >/dev/null 2>&1 ||
  gcloud iam service-accounts create "$SA_NAME" --project "$PROJECT" --display-name "GitHub Actions deployer"

# What `firebase deploy --only functions,hosting,firestore,storage` needs.
for ROLE in roles/firebase.admin roles/cloudfunctions.admin roles/iam.serviceAccountUser \
            roles/run.admin roles/artifactregistry.admin roles/serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$SA" --role "$ROLE" \
    --condition=None --quiet >/dev/null
done

gcloud iam workload-identity-pools describe github --project "$PROJECT" --location global >/dev/null 2>&1 ||
  gcloud iam workload-identity-pools create github --project "$PROJECT" --location global --display-name "GitHub"

# CEL list of trusted repositories, e.g. ['a/b', 'c/d'].
LIST=$(printf "'%s', " $REPOS); LIST="[${LIST%, }]"
CONDITION="assertion.repository in $LIST && assertion.ref == 'refs/heads/main'"
if gcloud iam workload-identity-pools providers describe github --project "$PROJECT" --location global \
  --workload-identity-pool github >/dev/null 2>&1; then
  gcloud iam workload-identity-pools providers update-oidc github --project "$PROJECT" --location global \
    --workload-identity-pool github --attribute-condition "$CONDITION" --quiet >/dev/null
else
  gcloud iam workload-identity-pools providers create-oidc github --project "$PROJECT" --location global \
    --workload-identity-pool github --display-name "GitHub Actions" \
    --issuer-uri "https://token.actions.githubusercontent.com" \
    --attribute-mapping "google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.ref=assertion.ref" \
    --attribute-condition "$CONDITION"
fi

for REPO in $REPOS; do
  gcloud iam service-accounts add-iam-policy-binding "$SA" --project "$PROJECT" \
    --role roles/iam.workloadIdentityUser \
    --member "principalSet://iam.googleapis.com/projects/$NUMBER/locations/global/workloadIdentityPools/github/attribute.repository/$REPO" \
    --quiet >/dev/null
done

echo
echo "Done. Trusted: main branch of: $REPOS"
echo "Add these two as GitHub repository VARIABLES (Settings → Secrets and variables → Actions → Variables):"
echo "  GCP_WIF_PROVIDER = projects/$NUMBER/locations/global/workloadIdentityPools/github/providers/github"
echo "  GCP_DEPLOY_SA    = $SA"
