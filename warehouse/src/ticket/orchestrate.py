"""The daily run in Dagster: uv run --group orchestrate dagster dev -m ticket.orchestrate

The collector is outside on purpose. If anything here breaks, tomorrow's prices are saved all the same.
"""

import os
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import dagster as dg
from dagster_dbt import DbtCliResource, DbtProject, dbt_assets, get_asset_key_for_model

from ticket import cli, daily

HERE = Path(__file__).resolve().parents[2]
RAW = cli.ROOT / "data" / "raw"
ZONE = "America/Argentina/Buenos_Aires"

os.environ.setdefault("TICKET_DB", str(cli.DATABASE))
project = DbtProject(project_dir=HERE, profiles_dir=HERE)
project.prepare_if_dev()

saved = dg.AssetSpec(
    "saved_prices", description="Parquet by date, written by the collector", group_name="raw"
)


@dg.asset_check(asset="saved_prices", blocking=True, description="A dead man's switch for the collector")
def collector_is_alive() -> dg.AssetCheckResult:
    days = daily.saved_days(RAW)
    quiet = daily.silence(days, datetime.now(ZoneInfo(ZONE)).date())
    return dg.AssetCheckResult(
        passed=quiet <= daily.STALE_AFTER,
        metadata={
            "last_day": str(days[-1]) if days else "none",
            "days_saved": len(days),
            "days_quiet": quiet,
        },
    )


@dbt_assets(manifest=project.manifest_path)
def models(context: dg.AssetExecutionContext, dbt: DbtCliResource):
    window = daily.window(daily.saved_days(RAW), daily.modelled_days(cli.DATABASE))
    context.log.info(f"New days: {window or 'none'}")
    yield from dbt.cli(["build", *window], context=context).stream()


@dg.asset(
    deps=[
        get_asset_key_for_model([models], m) for m in ("mart_ticket", "mart_branch_ticket", "mart_coverage")
    ],
    group_name="page",
    description="The files the page reads. If they look wrong, the ones from yesterday stay.",
)
def page_data() -> dg.MaterializeResult:
    cli.write_page()
    files = sorted(cli.PAGE.glob("*.json"))
    return dg.MaterializeResult(metadata={"files": len(files), "bytes": sum(f.stat().st_size for f in files)})


everything = dg.define_asset_job("daily", selection=dg.AssetSelection.all())

defs = dg.Definitions(
    assets=[saved, models, page_data],
    asset_checks=[collector_is_alive],
    jobs=[everything],
    schedules=[dg.ScheduleDefinition(job=everything, cron_schedule="30 20 * * *", execution_timezone=ZONE)],
    resources={"dbt": DbtCliResource(project_dir=project)},
)
