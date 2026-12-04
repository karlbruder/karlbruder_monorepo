"""Verify bounded local upload cleanup and rejection of nonlocal targets."""

import runpy
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

RESET = runpy.run_path(str(Path(__file__).with_name('local_reset_files.py')))


class LocalFileResetTests(unittest.TestCase):
    def clear(self, storage, **overrides):
        config = dict(DB_HOST='db', DB_NAME='postgres', S3_ENDPOINT_URL='http://ministack:4566', S3_BUCKET_NAME='local-bucket')
        config.update(overrides)
        with patch.dict(RESET['clear_local_files'].__globals__, {'settings': SimpleNamespace(**config)}):
            return RESET['clear_local_files'](storage)

    def test_cleanup_deletes_all_batches_and_keeps_bucket_configuration(self):
        storage = Mock()
        storage.list_objects_v2.side_effect = [
            {'Contents': [{'Key': str(i)} for i in range(1000)]}, {'Contents': [{'Key': 'last'}]}, {}]
        storage.delete_objects.return_value = {}
        self.assertEqual(self.clear(storage), 1001)
        self.assertEqual(storage.delete_objects.call_count, 2)
        storage.delete_bucket.assert_not_called()
        storage.put_bucket_cors.assert_not_called()

    def test_empty_bucket_needs_no_deletions(self):
        storage = Mock()
        storage.list_objects_v2.return_value = {}
        self.assertEqual(self.clear(storage), 0)
        storage.delete_objects.assert_not_called()

    def test_remote_storage_or_database_is_rejected_before_deleting(self):
        for overrides in ({'DB_HOST': 'remote-db'}, {'DB_NAME': 'remote'}, {'S3_ENDPOINT_URL': None},
                          {'S3_ENDPOINT_URL': 'https://s3.amazonaws.com'}):
            with self.subTest(overrides=overrides):
                storage = Mock()
                with self.assertRaisesRegex(RuntimeError, 'Refusing'):
                    self.clear(storage, **overrides)
                storage.assert_not_called()
                storage.list_objects_v2.assert_not_called()

    def test_partial_delete_error_stops_reset(self):
        storage = Mock()
        storage.list_objects_v2.return_value = {'Contents': [{'Key': 'proof.pdf'}]}
        storage.delete_objects.return_value = {'Errors': [{'Key': 'proof.pdf', 'Code': 'AccessDenied'}]}
        with self.assertRaisesRegex(RuntimeError, 'could not delete all'):
            self.clear(storage)
        self.assertEqual(storage.list_objects_v2.call_count, 1)


if __name__ == '__main__':
    unittest.main()
