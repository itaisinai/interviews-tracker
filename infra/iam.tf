# ============================================
# ECS Task Execution Role
# Used by ECS to pull images, write logs, and fetch secrets
# ============================================
resource "aws_iam_role" "ecs_execution" {
  name = "${local.app_name}-ecs-execution-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Principal = {
          Service = "ecs-tasks.amazonaws.com"
        }
        Action = "sts:AssumeRole"
      }
    ]
  })

  tags = {
    Name = "${local.app_name}-ecs-execution-role"
  }
}

resource "aws_iam_role_policy_attachment" "ecs_execution_policy" {
  role       = aws_iam_role.ecs_execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

resource "aws_iam_role_policy" "ecs_execution_ssm" {
  name = "${local.app_name}-ecs-execution-ssm-policy"
  role = aws_iam_role.ecs_execution.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "ssm:GetParameter",
          "ssm:GetParameters",
          "ssm:GetParametersByPath"
        ]
        Resource = [
          "arn:aws:ssm:${var.aws_region}:${local.account_id}:parameter/interviews-tracker/prod",
          "arn:aws:ssm:${var.aws_region}:${local.account_id}:parameter/interviews-tracker/prod/*"
        ]
      }
    ]
  })
}

# ============================================
# ECS Task Role
# Used by the application code running in the container
# ============================================
resource "aws_iam_role" "ecs_task" {
  name = "${local.app_name}-ecs-task-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Principal = {
          Service = "ecs-tasks.amazonaws.com"
        }
        Action = "sts:AssumeRole"
      }
    ]
  })

  tags = {
    Name = "${local.app_name}-ecs-task-role"
  }
}

resource "aws_iam_role_policy" "ecs_task_app_permissions" {
  name = "${local.app_name}-ecs-task-app-policy"
  role = aws_iam_role.ecs_task.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "ssm:GetParameter",
          "ssm:GetParameters",
          "ssm:GetParametersByPath"
        ]
        Resource = [
          "arn:aws:ssm:${var.aws_region}:${local.account_id}:parameter/interviews-tracker/prod",
          "arn:aws:ssm:${var.aws_region}:${local.account_id}:parameter/interviews-tracker/prod/*"
        ]
      }
    ]
  })
}

resource "aws_iam_role_policy" "ecs_task_bedrock" {
  name = "${local.app_name}-bedrock-sonnet"
  role = aws_iam_role.ecs_task.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = "bedrock:InvokeModel"
        Resource = "arn:aws:bedrock:us-east-1:${local.account_id}:inference-profile/us.anthropic.claude-sonnet-4-5-20250929-v1:0"
      },
      {
        Effect = "Allow"
        Action = "bedrock:InvokeModel"
        Resource = [
          for region in ["us-east-1", "us-east-2", "us-west-2"] :
          "arn:aws:bedrock:${region}::foundation-model/anthropic.claude-sonnet-4-5-20250929-v1:0"
        ]
        Condition = {
          StringEquals = {
            "bedrock:InferenceProfileArn" = "arn:aws:bedrock:us-east-1:${local.account_id}:inference-profile/us.anthropic.claude-sonnet-4-5-20250929-v1:0"
          }
        }
      }
    ]
  })
}
