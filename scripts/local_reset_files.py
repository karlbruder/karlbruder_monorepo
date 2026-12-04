"""Empty local development uploads while retaining the Ministack bucket setup."""

import boto3

from config import settings


def clear_local_files(storage) -> int:
    if (settings.DB_HOST.lower() != 'db' or settings.DB_NAME != 'postgres'
            or settings.S3_ENDPOINT_URL != 'http://ministack:4566'):
        raise RuntimeError('Refusing to delete files outside the local Compose Ministack environment')
    deleted = 0
    while True:
        objects = storage.list_objects_v2(Bucket=settings.S3_BUCKET_NAME, MaxKeys=1000).get('Contents', [])
        if not objects:
            return deleted
        result = storage.delete_objects(Bucket=settings.S3_BUCKET_NAME,
            Delete={'Objects': [{'Key': item['Key']} for item in objects], 'Quiet': True})
        if result.get('Errors'):
            raise RuntimeError('Ministack could not delete all local uploads. Fix storage access and retry the reset.')
        deleted += len(objects)


def main() -> None:
    storage = boto3.client('s3', endpoint_url=settings.S3_ENDPOINT_URL, region_name='us-east-2')
    deleted = clear_local_files(storage)
    print(f'Deleted {deleted} local upload(s) from Ministack.')


if __name__ == '__main__':
    main()
