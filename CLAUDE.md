# SFBM Operations OS

This branch contains the initial MVP archive at `sfbm-operations-os.zip`.

## Claude Code instructions

1. Extract `sfbm-operations-os.zip` into the repository root.
2. Review the FastAPI application, SQLAlchemy models, browser UI, and tests.
3. Remove generated files such as `.pytest_cache` and `sfbm_inventory.db` from source control.
4. Run the test suite.
5. Continue development from this MVP.

## Immediate priorities

- Add authentication and role-based permissions for remote staff, warehouse staff, employees, and subcontractors.
- Add QR/barcode scanning workflows for receiving, transfers, installation, returns, damage, and cycle counts.
- Add purchase orders and receiving against purchase orders.
- Add project and FieldPulse references without replacing FieldPulse as the project source of truth.
- Add audit logging and safeguards against negative inventory.
- Add deployment configuration and environment variables.
- Improve tests and database constraints.

## Local setup

```bash
unzip sfbm-operations-os.zip
cd sfbm-operations-os
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload
pytest
```
