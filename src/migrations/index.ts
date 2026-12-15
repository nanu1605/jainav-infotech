import * as migration_20261015_154806_initial from './20261015_154806_initial';
import * as migration_20261016_041511_site_settings_business_hours from './20261016_041511_site_settings_business_hours';
import * as migration_20261016_064507_phase4_private_files from './20261016_064507_phase4_private_files';
import * as migration_20261016_101604_phase5_voice_samples from './20261016_101604_phase5_voice_samples';
import * as migration_20261016_112233_phase5_voice_sample_lang from './20261016_112233_phase5_voice_sample_lang';
import * as migration_20261016_130245_phase5_team_quote from './20261016_130245_phase5_team_quote';
import * as migration_20261016_190338_phase7_store from './20261016_190338_phase7_store';
import * as migration_20261017_040434_phase8_licensing from './20261017_040434_phase8_licensing';
import * as migration_20261017_045458_phase8_email_claims from './20261017_045458_phase8_email_claims';
import * as migration_20261017_060635_phase9_store_operations from './20261017_060635_phase9_store_operations';
import * as migration_20261017_065846_phase9_job_tasks from './20261017_065846_phase9_job_tasks';
import * as migration_20261101_053510_store_privacy_requests from './20261101_053510_store_privacy_requests';
import * as migration_20261101_054600_store_unconfirmed_newsletter from './20261101_054600_store_unconfirmed_newsletter';
import * as migration_20261101_055314_store_retention from './20261101_055314_store_retention';
import * as migration_20261101_060337_store_chargeback from './20261101_060337_store_chargeback';
import * as migration_20261102_135031_launch_grievance_officer from './20261102_135031_launch_grievance_officer';
import * as migration_20261107_053201_payload_3_92 from './20261107_053201_payload_3_92';
import * as migration_20261214_090916_localized_link_urls from './20261214_090916_localized_link_urls';
import * as migration_20261214_220217_drop_shared_link_urls from './20261214_220217_drop_shared_link_urls';

export const migrations = [
  {
    up: migration_20261015_154806_initial.up,
    down: migration_20261015_154806_initial.down,
    name: '20261015_154806_initial',
  },
  {
    up: migration_20261016_041511_site_settings_business_hours.up,
    down: migration_20261016_041511_site_settings_business_hours.down,
    name: '20261016_041511_site_settings_business_hours',
  },
  {
    up: migration_20261016_064507_phase4_private_files.up,
    down: migration_20261016_064507_phase4_private_files.down,
    name: '20261016_064507_phase4_private_files',
  },
  {
    up: migration_20261016_101604_phase5_voice_samples.up,
    down: migration_20261016_101604_phase5_voice_samples.down,
    name: '20261016_101604_phase5_voice_samples',
  },
  {
    up: migration_20261016_112233_phase5_voice_sample_lang.up,
    down: migration_20261016_112233_phase5_voice_sample_lang.down,
    name: '20261016_112233_phase5_voice_sample_lang',
  },
  {
    up: migration_20261016_130245_phase5_team_quote.up,
    down: migration_20261016_130245_phase5_team_quote.down,
    name: '20261016_130245_phase5_team_quote',
  },
  {
    up: migration_20261016_190338_phase7_store.up,
    down: migration_20261016_190338_phase7_store.down,
    name: '20261016_190338_phase7_store',
  },
  {
    up: migration_20261017_040434_phase8_licensing.up,
    down: migration_20261017_040434_phase8_licensing.down,
    name: '20261017_040434_phase8_licensing',
  },
  {
    up: migration_20261017_045458_phase8_email_claims.up,
    down: migration_20261017_045458_phase8_email_claims.down,
    name: '20261017_045458_phase8_email_claims',
  },
  {
    up: migration_20261017_060635_phase9_store_operations.up,
    down: migration_20261017_060635_phase9_store_operations.down,
    name: '20261017_060635_phase9_store_operations',
  },
  {
    up: migration_20261017_065846_phase9_job_tasks.up,
    down: migration_20261017_065846_phase9_job_tasks.down,
    name: '20261017_065846_phase9_job_tasks',
  },
  {
    up: migration_20261101_053510_store_privacy_requests.up,
    down: migration_20261101_053510_store_privacy_requests.down,
    name: '20261101_053510_store_privacy_requests',
  },
  {
    up: migration_20261101_054600_store_unconfirmed_newsletter.up,
    down: migration_20261101_054600_store_unconfirmed_newsletter.down,
    name: '20261101_054600_store_unconfirmed_newsletter',
  },
  {
    up: migration_20261101_055314_store_retention.up,
    down: migration_20261101_055314_store_retention.down,
    name: '20261101_055314_store_retention',
  },
  {
    up: migration_20261101_060337_store_chargeback.up,
    down: migration_20261101_060337_store_chargeback.down,
    name: '20261101_060337_store_chargeback',
  },
  {
    up: migration_20261102_135031_launch_grievance_officer.up,
    down: migration_20261102_135031_launch_grievance_officer.down,
    name: '20261102_135031_launch_grievance_officer',
  },
  {
    up: migration_20261107_053201_payload_3_92.up,
    down: migration_20261107_053201_payload_3_92.down,
    name: '20261107_053201_payload_3_92',
  },
  {
    up: migration_20261214_090916_localized_link_urls.up,
    down: migration_20261214_090916_localized_link_urls.down,
    name: '20261214_090916_localized_link_urls',
  },
  {
    up: migration_20261214_220217_drop_shared_link_urls.up,
    down: migration_20261214_220217_drop_shared_link_urls.down,
    name: '20261214_220217_drop_shared_link_urls'
  },
];
