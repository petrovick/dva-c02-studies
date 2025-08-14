import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, ScanCommand } from '@aws-sdk/lib-dynamodb';

/**
 *
 * Event doc: https://docs.aws.amazon.com/apigateway/latest/developerguide/set-up-lambda-proxy-integrations.html#api-gateway-simple-proxy-for-lambda-input-format
 * @param {Object} event - API Gateway Lambda Proxy Input Format
 *
 * Return doc: https://docs.aws.amazon.com/apigateway/latest/developerguide/set-up-lambda-proxy-integrations.html
 * @returns {Object} object - API Gateway Lambda Proxy Output Format
 *
 */

const TABLE_NAME = process.env.TABLE_NAME;
if (!TABLE_NAME) {
    // Fail fast if the env var isn't configured in template.yaml
    console.warn('Missing env var TABLE_NAME');
}

const ddbClient = new DynamoDBClient({});
const ddb = DynamoDBDocumentClient.from(ddbClient, {
    marshallOptions: { removeUndefinedValues: true },
});

const ok = (body: unknown, statusCode = 200): APIGatewayProxyResult => ({
    statusCode,
    headers: {
        'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
});

const err = (message: string, statusCode = 500): APIGatewayProxyResult => ({
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
});

export const lambdaHandler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
    try {
        if (!TABLE_NAME) {
            return err('Server misconfiguration: TABLE_NAME not set', 500);
        }

        let items: any[] = [];

        let lastEvaluatedKey: Record<string, unknown> | undefined = undefined;
        do {
            const resp: any = await ddb.send(
                new ScanCommand({
                    TableName: TABLE_NAME,
                    ExclusiveStartKey: lastEvaluatedKey,
                })
            );

            if (resp.Items) {
                items = items.concat(resp.Items);
            }
            lastEvaluatedKey = resp.LastEvaluatedKey;
        } while (lastEvaluatedKey);

        return ok({
            count: items.length,
            items,
        }, 200);
    } catch (error) {
        console.log(error);
        return err('Internal Server Error', 500);
    }
};
